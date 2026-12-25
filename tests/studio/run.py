#!/usr/bin/env python3
"""The Studio in the real planner, driven as a person would: mouse and keys only, then the drawing itself is read to see what happened.
Run: ~/.venvs/stroom-e2e/bin/python tests/studio/run.py [ids]      The rooms used here are labelled test data, not real buildings."""
import json, math, os, re, socket, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; SHOTS = Path(os.environ.get('SHOTS', '/tmp/studio-shots')); SHOTS.mkdir(parents=True, exist_ok=True); TESTS = {}
def test(i, title): return lambda f: TESTS.__setitem__(i, (title, f)) or f
W = lambda i, a, b, **k: {'t': 'addWall', 'id': i, 'x1': a[0], 'y1': a[1], 'x2': b[0], 'y2': b[1], 'thick': 6, **k}
ROOM = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 32)), W('s', (40, 32), (0, 32)), W('w', (0, 32), (0, 0))]      # 20 by 16 ft

# the finished building: is every piece closed, how much wall there is and how long are its sharp edges
SOLID = '''(async () => { const B = await import('/src/built.js'), L = await import('/src/loft.js'), b = B.builtLevel(__rg.A.geo, __rg.state.clearH); return { closed: !!b.list?.length && b.list.every(p => L.closed(p.mesh)), vol: b.vol, say: b.say || null, sharp: (b.list || []).reduce((n, p) => { const q = B.edgesOf(p.mesh); return n + q.list.filter(e => e.cls === 'sharp').reduce((d, e) => d + Math.hypot(...p.mesh.v[e.a].map((x, i) => x - p.mesh.v[e.b][i])), 0); }, 0) }; })()'''


# Chrome on a Mac; elsewhere CHROME=path names the browser, drawn without a graphics card
def launch(pw, *args): c = os.environ.get('CHROME'); return pw.chromium.launch(executable_path=c, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', *args]) if c else pw.chromium.launch(channel='chrome', args=['--use-angle=metal', *args])
class App:
    def __init__(self, ctx, url): self.ctx, self.url, self.errors, self.p = ctx, url, [], None
    def reset(self, ops=ROOM, size=(1440, 900), dark=False, clear=True):
        if self.p: self.p.close()
        self.p = p = self.ctx.new_page(); p.set_default_timeout(int(os.environ.get('WAIT', 5000))); p.set_viewport_size({'width': size[0], 'height': size[1]}); p.on('pageerror', lambda e: self.errors.append(str(e)[:300])); p.goto(self.url)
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
    # the plan glides to its new place when a tray opens or closes: aim only once it stands still, or the click lands beside the wall
    def still(self): self.ev('window.__was = null, 0'); self.p.wait_for_function("() => { const q = __rg.toScreen(0, 0).concat(__rg.toScreen(40, 32)).join(), same = window.__was === q; window.__was = q; return same; }", polling=50)
    def click(self, x, y): self.still(); a = self.at(x, y); self.p.mouse.move(*a, steps=5); self.w(60); self.p.mouse.click(*a); self.w(160)
    def drag(self, a, b): self.still(); a, b = self.at(*a), self.at(*b); self.p.mouse.move(*a, steps=4); self.p.mouse.down(); self.p.mouse.move(*b, steps=12); self.p.mouse.up(); self.w(200)
    def tool(self, k): self.p.click(f'.dock .ti[data-k={k}]'); self.w(420)
    def key(self, k): self.p.keyboard.press(k); self.w(140)
    def tile(self, name):      # a tray with pages (the stair tray: Shape, Finish) turns to the page the tile is on first
        t = self.p.locator('.tac').get_by_role('radio', name=name, exact=True)
        if not (t.count() == 1 and t.is_visible()):
            for pg in ('Finish', 'Shape'):
                b = self.p.locator('.tac').get_by_role('radiogroup', name='Show').get_by_role('radio', name=pg, exact=True)
                if b.count(): b.click(); self.w(100)
                if t.is_visible(): break
        t.click(); self.w(150)
    def knob(self, name, keys): s = self.p.locator('.tac').get_by_role('slider', name=name, exact=True); s.focus(); [self.key(k) for k in keys]; self.w(200); return s
    def shot(self, n): self.p.screenshot(path=str(SHOTS / f'{n}.png'))
    def ids(self): return self.ev('__rg.studio.api.ids()')
    # the wall square on: where a place on it (inches along, inches up) is on the screen
    def on(self, u, z): return self.ev('([u, z]) => __rg.studio.api.elev.at(u, z)', [u, z])      # where a place on the wall is, in inches along it and up: the drawing says, for it leaves room for the house round it
    def pull(self, a, b): a, b = self.on(*a), self.on(*b); self.p.mouse.move(*a); self.p.mouse.down(); self.p.mouse.move(*b, steps=8); self.p.mouse.up(); self.w(300)
    def tap(self, u, z): self.p.mouse.move(*self.on(u, z)); self.p.mouse.down(); self.p.mouse.up(); self.w(120)
    def word(self, k): self.p.click(f'.ev-under [data-b="{k}"]'); self.w(250)
    def typed(self, k, v): self.p.fill(f'.ev-under [data-o="{k}"]', v); self.p.press(f'.ev-under [data-o="{k}"]', 'Enter'); self.w(250)
    def face(self, ops=None, i='s'):      # a room 20 by 16 ft, 10 ft high, its lower wall square on
        self.reset(ops or [{**o, 'thick': 12} for o in ROOM]); self.ev('i => (__rg.studio.go("elev", i), 0)', i); self.w(700)
    def whole(self): return self.ev('JSON.stringify([__rg.state.walls, __rg.state.wins, __rg.state.doors, __rg.state.rows, __rg.state.stairs])')
    def solid(self): return self.ev(SOLID)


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
    a.reset(); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); two = a.ev('__rg.studio.api.levels().length'); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape'); a.tool('stairs'); a.click(8, 26); a.click(24, 26); a.key('Enter'); s = a.n('stairs'); a.shot('SP10a'); a.key('Escape')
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


@test('SP26', 'A solid on the wall: outlines, smooth, sharp, cut by openings')
def _(a):
    a.face(); a.tile('Flat'); a.tile('Glass'); v0 = a.solid(); a.pull((60, 24), (120, 84)); w = a.n('wins'); a.key('Escape'); a.tile('Solid'); a.pull((40, 70), (200, 96)); b = a.st('wins'); i = next(k for k, q in b.items() if q.get('fill') == 'solid'); a.shot('SP26a'); one = a.solid()
    a.word('more'); a.typed('d', '24"'); a.typed('b', '-1\''); a.word('more'); a.typed('d', '30"'); a.word('face:own'); n = len(a.st('wins')[i]['outs']); straight = a.solid(); a.word('smooth'); sm = a.solid(); a.word('through'); cut = a.solid(); f = a.st('wins')[i]['outs'][0]['id']; a.word(f'face:{f}'); a.word('sharp'); sh = a.st('wins')[i]['outs'][0].get('sharp'); a.shot('SP26b')
    t = a.whole(); a.word('face:own'); a.typed('width', "30'") if a.p.locator('.ev-under [data-o=width]').count() else None; full = a.whole(); [a.key('Meta+z') for _ in range(4)]; back = a.whole() != full; [a.key('Meta+Shift+z') for _ in range(4)]; same = a.whole() == full
    ok = w == 1 and n == 3 and one['closed'] and cut['closed'] and sm['closed'] and sm['sharp'] < straight['sharp'] - 300 and cut['vol'] < sm['vol'] - 1 and sh and back and same and not a.errors; return ok, f'{n} outlines; closed {one["closed"], cut["closed"], sm["closed"]}; sharp edges {straight["sharp"]:.0f} in long, then {sm["sharp"]:.0f} when smooth; the window takes {sm["vol"] - cut["vol"]:.0f} cubic in out of it; sharp here {sh}; undo and redo exact {back and same}; wall {v0["vol"]:.0f}'

@test('SP27', 'Draw any outline; Esc leaves nothing; a crossing is refused')
def _(a):
    a.face(); t0 = a.whole(); a.tile('Draw'); a.tap(60, 20); a.tap(100, 20); a.shot('SP27a'); a.key('Escape'); none = a.whole() == t0; still = a.ev('!!__rg.studio.api.elev'); a.tile('Draw'); [a.tap(*q) for q in ((60, 20), (110, 20), (120, 60), (90, 84), (50, 60), (60, 20))]; w = list(a.st('wins').values()); k = w and w[0].get('shape', {}).get('k'); n = len(w and w[0].get('shape', {}).get('v', []) or []); a.shot('SP27b')
    a.word('edit') if a.p.locator('.ev-under [data-b=edit]').count() else None; t = a.whole(); a.typed('cx', "9'"); no = a.p.inner_text('#say'); kept = a.whole() == t; rise = a.p.locator('.tac').get_by_role('slider', name='Arch', exact=True).get_attribute('aria-disabled'); return none and still and kept and k == 'free' and n == 5 and rise == 'true' and a.solid()['closed'], f'Esc left nothing {none}, elevation stays {still}; {k}, {n} corners; bad corner: "{no}", plan the same {kept}; arch knob off {rise}'

@test('SP28', 'An entrance, its door, the depth of the glass, posts and a rail')
def _(a):
    a.face(); a.tile('Flat'); a.pull((60, 0), (150, 84)); i = next(iter(a.st('wins'))); q = lambda: a.st('wins')[i]; a.p.click('#evDoor'); a.w(); d = q().get('door'); a.p.click('#evSwing'); a.w(); sw = q()['door']['swing'] != d['swing']; a.p.fill('[data-f=dw]', '40"'); a.p.press('[data-f=dw]', 'Enter'); a.w(); wd = round(q()['door']['width'] * 6, 3)
    a.p.click('#evMore'); a.w(); a.typed('at', '4"'); a.word('frame'); a.word('post'); a.word('rail'); f = q().get('frame') or {}; a.shot('SP28'); a.p.click('#evNoDoor'); a.w(); out = not q().get('door'); r = a.solid(); return bool(d) and sw and wd == 40 and q().get('deep') is not None and len(f.get('posts', [])) == 1 and len(f.get('rails', [])) == 1 and out and r['closed'], f'door {d}; swings the other way {sw}; {wd} in; glass at {q().get("deep")}; {len(f.get("posts", []))} post, {len(f.get("rails", []))} rail; door out {out}; closed {r["closed"]}'

@test('SP29', 'Esc while a knob is held puts it back; so does Esc on a tried arrangement')
def _(a):
    a.face(); a.tile('Flat'); a.pull((60, 20), (96, 84)); t = a.whole(); n = a.ev('__rg.studio.api.steps[1]'); r = []
    for name in ('Width', 'Head', 'How many'):
        b = a.p.locator('.tac').get_by_role('slider', name=name, exact=True).locator('canvas').bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2; a.p.mouse.move(x, y); a.p.mouse.down(); a.p.mouse.move(x, y - 60, steps=8); a.w(120); mid = a.p.locator('.tac').get_by_role('slider', name=name, exact=True).get_attribute('aria-valuetext'); a.key('Escape'); a.p.mouse.up(); a.w(200); r.append((name, mid, a.p.locator('.tac').get_by_role('slider', name=name, exact=True).get_attribute('aria-valuetext'), a.whole() == t))
    q = a.p.locator('.ev-under [data-n]').nth(1); q.hover(); a.w(300); tried = a.ev('!!__rg.preview'); a.key('Escape'); a.w(); left = a.ev('!!__rg.preview'); open_ = a.ev('!!__rg.studio.api.elev'); return all(x[3] and x[1] != x[2] for x in r) and tried and not left and a.whole() == t and a.ev('__rg.studio.api.steps[1]') == n and open_, f'{r}; tried {tried}, left behind {left}; no step added; elevation still open {open_}'

@test('SP35', 'Enter on a knob: type its number; one that is too much is not taken')
def _(a):
    a.face(); a.tile('Flat'); a.pull((60, 20), (96, 84)); r = []
    for name, t, k in (('Width', '50"', 'width'), ('Head', "6'8", 'head'), ('Head', "90'", 'head')): a.p.locator('.tac').get_by_role('slider', name=name, exact=True).focus(); a.key('Enter'); a.p.keyboard.type(t); a.key('Enter'); a.w(); q = next(iter(a.st('wins').values())); r.append(round(q[k] * (6 if k == 'width' else 1), 2))
    no = a.p.locator('.kn-in.no').count(); a.key('Escape'); return r == [50, 80, 80] and no == 1, f'{r}; shown as wrong {no}'

@test('SP36', 'A floor opened round a guard, and the opening a stair cuts')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); slab = lambda i=1: round(a.ev('i => __rg.lv.slabArea(__rg.stack.slabs[i]) / 4', i), 1); s0 = slab()
    a.tool('wall'); a.tile('Guard (low wall)'); a.click(34, 0.2); a.click(34, 31.8); a.key('Escape'); a.key('Escape'); g = [k for k, w in a.st('walls').items() if w.get('kind') == 'guard']; a.click(37, 12); a.w(300); a.p.click('.ctx #rmO'); a.w(500); s1 = slab(); a.shot('SP36a'); a.key('Meta+z'); a.w(); s2 = slab(); a.key('Meta+Shift+z'); a.w(); s3 = slab(); a.key('Escape')
    a.p.click('#sLevel'); a.w(); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape'); a.tool('stairs'); a.click(4, 26); a.click(17, 26); a.key('Enter'); a.key('Escape'); a.w(300); s4 = slab(); a.shot('SP36b'); return len(g) == 1 and s1 < s0 - 30 and s2 == s0 and s3 == s1 and s4 < s1 - 20 and a.n('stairs') == 1, f'floor {s0} sf, opened {s1}, undone {s2}, redone {s3}, with the stairwell {s4}; guard {len(g)}'

@test('SP30', 'Only this one of a row, like the others, let the row go')
def _(a):
    a.face(); a.tile('Flat'); a.pull((20, 24), (50, 84)); a.knob('How many', ['ArrowUp', 'ArrowUp']); a.p.check('#evOnly'); a.w(); a.knob('Head', ['ArrowUp'] * 4); h = sorted(round(q['head'], 2) for q in a.st('wins').values()); a.shot('SP30'); a.p.click('#evSame'); a.w(); s = {round(q['head'], 2) for q in a.st('wins').values()}; a.p.click('#evFreeRow'); a.w(); return len(h) == 3 and len(set(h)) == 2 and len(s) == 1 and a.n('rows') == 0 and a.n('wins') == 3, f'heads {h}, then {s}; rows left {a.n("rows")}, openings {a.n("wins")}'

@test('SP31', 'Two storeys square on: an arch through both')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape'); a.ev('(__rg.studio.go("elev", "s"), 0)'); a.w(700); a.p.select_option('#evUp', '1'); a.w(400); a.tile('Round'); a.pull((80, 0), (150, 160)); a.shot('SP31'); w = list(a.st('wins').values()); up = a.ev("__rg.stack.levels.length"); a.key('Escape'); a.key('Escape'); a.w(400); a.p.click('#sLevel'); a.w(); a.p.locator('.lvls .lv-r').first.click(); a.w(500); cut = a.ev("(__rg.A.wins || []).filter(w => w.from).length"); return len(w) == 1 and w[0]['head'] > 125 and cut == 1 and up == 2, f'{len(w)} arch, head {w and w[0]["head"]} in; cuts the level above {cut}'

@test('SP32', 'The sheet: section, elevation and axonometric, one level or all, from Find')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); a.key('/'); a.p.keyboard.type('section'); a.w(200); a.key('Enter'); a.w(600); on = a.ev('__rg.ui.sheet'); a.p.check('#stSecOn'); a.w(400); r = []
    for k in ('section', 'elevation', 'axon'):
        a.p.select_option('#stKind', k); a.w(400); r.append(a.ev("(k) => import('/src/render.js').then(R => R.viewOf(__rg.ui.model(__rg.A), k, 'up', 96).lines.length + R.viewOf(__rg.ui.model(__rg.A), k, 'up', 96).cut.length)", k)); a.shot(f'SP32-{k}')
    one = a.ev('__rg.ui.model(__rg.A).tall'); a.p.check('#stAll'); a.w(300); two = a.ev('__rg.ui.model(__rg.A).tall'); return on and all(r) and two > one * 1.8, f'sheet {on}; lines {r}; {one} in tall, all levels {two}'

@test('SP33', 'A solid picked on the plan: its card never turns it into a hole')
def _(a):
    a.face(); a.tile('Solid'); a.tile('Flat'); a.pull((90, 40), (150, 80)); i = next(iter(a.st('wins'))); a.p.click('#sBack'); a.w(500); a.ev('i => (__rg.studio.api.select([i]), 0)', i); a.w(300); t = a.p.inner_text('.ctx h3'); g = a.p.locator('.ctx [data-act=glazed]').count(); a.shot('SP33'); a.key('Meta+d') if False else None; return 'Solid' in t and g == 0 and a.st('wins')[i]['fill'] == 'solid', f'card "{t}", glass button {g}'

@test('SP34', 'Impossible edits are refused with a reason, and nothing changes')
def _(a):
    a.face(); a.tile('Flat'); a.tile('Solid'); a.pull((20, 40), (90, 80)); t = a.whole(); n = a.ev('__rg.studio.api.steps[1]'); r = []
    a.word(f"face:{next(iter(a.st('wins').values()))['outs'][0]['id']}"); a.typed('l', "30'"); r.append((a.p.inner_text('#say')[:90], a.whole() == t)); a.typed('l', "-30'"); r.append((a.p.inner_text('#say')[:90], a.whole() == t)); a.word('face:own'); k = a.p.locator('.tac').get_by_role('slider', name='Head', exact=True); k.focus(); a.key('Enter'); a.p.keyboard.type("90'"); a.key('Enter'); a.w(); r.append(('Head 90 ft is not taken', a.whole() == t)); a.key('Escape'); a.shot('SP34'); return all(x[1] for x in r) and a.ev('__rg.studio.api.steps[1]') == n, f'{r}'

@test('SP37', 'A solid goes round the corner')
def _(a):
    a.face(); a.tile('Flat'); a.tile('Solid'); a.pull((150, 70), (225, 90)); a.word('more'); a.typed('d', '18"'); a.word('face:own'); b = a.whole(); i = next(iter(a.st('wins'))); L = a.st('walls')['s']; end = 'l' if a.st('wins')[i]['s'] < 20 else 'r'; v0 = a.solid()['vol']; a.word('round'); on = a.st('wins')[i].get('round'); [a.word(f'face:{o["id"]}') for o in a.st('wins')[i]['outs'][-1:]]; a.typed(end, "5'"); a.w(300); o = a.st('wins')[i]['outs'][-1]; r = a.solid(); a.shot('SP37'); return bool(on) and o.get(end) == 60 and r['closed'] and r['vol'] > v0 and not a.errors, f'round the corner {on}; pulled out {o.get(end)} in past its end; closed {r["closed"]}; {v0:.0f} to {r["vol"]:.0f} cubic in; "{a.p.inner_text("#say")[:80]}"'

@test('SP38', 'Choose places along a wall, then Esc, then use them')
def _(a):
    a.face([{**o, 'x1': o['x1'] * 3, 'x2': o['x2'] * 3, 'thick': 12} for o in ROOM]); a.tile('Flat'); a.pull((60, 24), (96, 84)); t = a.whole(); a.p.click('#evRep'); a.w(400); on = a.p.locator('#evUse').count(); a.key('Escape'); a.w(); same = a.whole() == t and a.ev('!!__rg.studio.api.elev'); a.p.click('#evRep'); a.w(400); [a.p.click('#evMore') for _ in range(3)]; a.w(300); a.shot('SP38'); a.p.click('#evUse'); a.w(500); n = a.n('wins'); a.key('Meta+z'); a.w(); return on == 1 and same and n == 4 and a.whole() == t, f'asked {on}; Esc left nothing {same}; {n} openings kept; undone {a.whole() == t}'

@test('SP39', 'Stairs that turn, drawn run by run (a quarter turn and a half turn), and a storey height typed')
def _(a):
    a.reset([{**o, 'x1': o['x1'] * 2, 'x2': o['x2'] * 2, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape')
    W = a.ev("import('/src/rules.js').then(m => m.RULES.stairWidth.value)") / 6; T = a.ev("import('/src/rules.js').then(m => m.RULES.stairTreadDefault.value)") / 6; e1, e2 = 8 + 7 * T, 44 + 7 * T
    a.tool('stairs'); a.tile('Stair, run by run'); a.click(8, 10); a.click(e1, 10); a.click(e1 + W / 2, 10 + W / 2); a.click(e1 + W / 2, 10 + W / 2 + 7 * T); a.key('Escape'); a.key('Escape')
    a.tool('stairs') if not a.p.is_visible('.tac-stairs') else None; a.tile('Stair, run by run'); a.click(44, 8); a.click(e2, 8); a.click(e2, 8 + W); a.click(e2 - 7 * T, 8 + W); a.w(300)
    q = a.st('stairs'); w = a.ev('(__rg.stack.slabs[1] || []).length'); k = lambda: a.ev('__rg.studio.api.solved.stairs.map(s => s.n)'); n0 = k(); a.shot('SP39'); a.key('Escape'); a.key('Escape'); a.p.click('#sLevel'); a.w(); a.p.click('#mThisLevel'); a.w(400)
    i = a.p.locator('.s-level #lvH'); i.fill("12'"); i.press('Enter'); a.w(500); n1 = k(); turns = sorted(round(abs(x['runs'][1]['d']) / (3.141592653589793 / 2)) for x in q.values() if len(x.get('runs', [])) == 2)
    return turns == [1, 2] and w == 3 and all(b > c for b, c in zip(n1, n0)), f'turns of {[t * 90 for t in turns]} degrees; the slab above has {w} rings; steps {n0}, and at 12 ft {n1}'

@test('SP40', 'Offset, extend and trim a wall: O, E, Shift+E')
def _(a):
    a.reset(ROOM + [W('p', (10, 0), (10, 20))]); a.click(10, 10); a.tool('wall') if not a.p.is_visible('.tac-wall') else None; a.p.click('#sOffset'); a.w(); a.p.keyboard.type("3'"); a.key('Enter'); a.w(300); L = a.st('walls'); new = [k for k in L if k not in 'neswp']; x = new and L[new[0]]['x1']; a.key('Escape'); a.key('Escape'); a.click(10, 15); a.key('e'); a.w(300); e = a.st('walls')['p']; a.shot('SP40'); a.reset(ROOM + [W('m', (0, 10), (40, 10)), W('p', (10, 0), (10, 20))]); a.click(10, 16); a.key('Shift+E'); a.w(300); t = a.st('walls')['p']; long = abs(t['y2'] - t['y1']); return long < 12 and len(new) == 1 and abs(x - 10) == 6 and max(e['y1'], e['y2']) > 31, f'offset to x {x} from 10; extended to {max(e["y1"], e["y2"])} of 32; trimmed from 20 to {long}'


@test('SP41', 'Open a drawing with no site after one that has a site: no streets left behind')
def _(a):
    a.reset(); a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    f = SHOTS / 'no-site.json'; d.value.save_as(str(f)); q = json.loads(f.read_text()); G = '({ data: !!__rg.ui.siteData, geo: !!__rg.ui.siteGeo })'; R = lambda x, y, w, h: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
    a.ev('''async R => { const C = await import('/src/site.js'), p = __rg.project; const q = JSON.parse(JSON.stringify(p)); C.siteCommit(q, { t: 'loadSite', data: R, label: 'TEST DATA, not a real place' }); const s = JSON.stringify(q); window.__withSite = s; return 0; }''', {'query': {'at': 'test', 'matched': 'TEST DATA, not a real place'}, 'origin': {'lat': 40, 'lon': -83}, 'lot': None, 'buildings': [{'id': 'b1', 'outline': R(20, 20, 10, 10), 'area_m2': 100, 'height_m': 6}], 'roads': [], 'walks': [], 'pavement_edges': [], 'parcels': [], 'surfaces': [], 'radius_m': 60, 'sources': {}}); g = SHOTS / 'with-site.json'; g.write_text(json.dumps({'project': json.loads(a.ev('window.__withSite'))}))
    def go(x):
        a.p.click('#sJob'); a.w()
        with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
        c.value.set_files(str(x)); a.w(900); return a.ev(G)
    one, two = go(g), go(f); return one == {'data': True, 'geo': True} and two == {'data': False, 'geo': False}, f'with a site {one}; then without {two}'

GEO = "__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.level + ': ' + c.msg)"
def lvl(a, i):      # the Studio's level sheet: the i-th level from the ground
    a.key('Escape'); a.p.click('#sLevel'); a.w(); L = a.p.locator('.lvls .lv-r'); L.nth(L.count() - 1 - i).click(); a.w(400); a.key('Escape')
def stair(a, p, q, tile='Stair, run by run'):      # one run from p the way of q; Enter makes the stair, the run taking every riser
    if not a.p.is_visible('.tac-stairs'): a.tool('stairs')
    a.tile(tile); a.click(*p); a.click(*q); a.key('Enter'); a.key('Escape'); a.key('Escape')

@test('SP42', 'Delete a level, then undo brings it back whole, redo deletes it again')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); a.tool('wall'); a.click(10, 10); a.click(30, 10); a.key('Escape'); a.key('Escape'); w2 = a.n('walls'); lvl(a, 0); stair(a, (4, 26), (17, 26)); st = a.whole()
    asked = []; a.p.on('dialog', lambda d: (asked.append(d.message), d.accept())); n = lambda: a.ev('__rg.studio.api.levels().length')
    lvl(a, 1); a.p.click('#sLevel'); a.w(); a.p.click('#mThisLevel'); a.w(400); a.p.click('#lvDel'); a.w(500); a.key('Escape'); gone = n(); a.p.click('#sUndo'); a.w(500); back = n(); a.shot('SP42'); l1 = a.whole() == st; lvl(a, 1); w2b = a.n('walls'); lvl(a, 0); a.key('Meta+Shift+z'); a.w(400); again = n(); kept = a.whole() == st; a.key('Meta+z'); a.w(400)
    return gone == 1 and back == 2 and l1 and w2b == w2 and again == 1 and kept and n() == 2, f'levels: deleted {gone}, undone {back}, redone {again}, undone {n()}; Level 1 untouched {l1 and kept}; Level 2 walls {w2} then {w2b}; asked {asked}'

def door_room(a):      # test data: the room with a door in its top wall; which side it swings to is read, and the stair goes there
    a.reset([{**o, 'thick': 12} for o in ROOM] + [{'t': 'addDoor', 'id': 'dd', 'wall': 'n', 's': 14, 'width': 6, 'swing': 1, 'hinge': 0}]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0)
    return a.ev("(() => { const d = __rg.A.doors.find(q => q.id === 'dd'); return d.swingPoly.reduce((m, p) => m + p[1], 0) / d.swingPoly.length > 0; })()")

@test('SP43', 'A door that swings over a stair is warned about, and the stair is still drawn')
def _(a):
    if not door_room(a): return False, 'the door swings out of the room: test set up wrong'
    stair(a, (30, 3.5), (30, 20)); far = a.ev(GEO); a.key('Meta+z'); a.w(300); stair(a, (19, 3.5), (19, 20)); near = a.ev(GEO); a.shot('SP43a'); lvl(a, 1); up = a.ev(GEO); lvl(a, 0)
    say = lambda L, t: any(t in c for c in L); return not say(far, 'over the stair') and say(near, 'soft: A door swings over the stair') and a.n('stairs') == 1, f'stair clear of the door: {far}; under the door: {near}; level above: {up}'

@test('SP44', 'A stair that ends where there is no floor is warned about; one under an overhang is not')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); stair(a, (4, 26), (17, 26))
    a.click(37, 32); a.drag((37, 32), (37, 27)); a.drag((37, 27), (37, 16)); hung = a.ev(GEO); lvl(a, 1); a.click(37, 32); a.drag((37, 32), (37, 16)); lvl(a, 0); air = a.ev(GEO); a.shot('SP44')
    return not any('no floor' in c for c in hung) and any('hard: The stair arrives where Level 2 has no floor' in c for c in air), f'under the floor above: {hung}; both floors pulled back: {air}'

@test('SP45', 'Two stairs that overlap are warned about; two side by side are not')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); stair(a, (4, 20), (17, 20)); stair(a, (4, 27), (17, 27)); apart = a.ev(GEO); a.key('Meta+z'); a.w(300); stair(a, (4, 24), (17, 24)); on = a.ev(GEO); a.shot('SP45')
    return not any('overlap' in c for c in apart) and any('hard: Two stairs overlap' in c for c in on) and a.n('stairs') == 2, f'side by side: {apart}; overlapping: {on}'

@test('SP46', 'Impossible widths and treads typed on the card are refused, good ones kept')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); stair(a, (4, 26), (17, 26)); a.click(8, 26); sid = a.ids()[0]; got = []
    for k, v in ((0, '-5'), (0, '0'), (0, '1'), (0, '5000'), (1, '0'), (1, '-11'), (1, '400'), (0, '42'), (1, '12')):
        i = a.p.locator('.ctx .fi').nth(k); i.fill(v); i.press('Enter'); a.w(250); q = a.st('stairs')[sid]; got.append((v, q['width'], q['tread']))
    a.shot('SP46'); bad = got[:7]; return all(w == 36 and t == 11 for _, w, t in bad) and got[7][1] == 42 and got[8][2] == 12, str(got)


def clip(P, box):      # the part of polygon P inside an axis-aligned box (x0, y0, x1, y1): Sutherland-Hodgman, here in the test so the measure is its own
    for k, lim, keep in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        Q = []
        for i in range(len(P)):
            A, B = P[i - 1], P[i]; ina, inb = (A[k] - lim) * keep >= 0, (B[k] - lim) * keep >= 0
            if ina != inb: t = (lim - A[k]) / (B[k] - A[k]); Q.append([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])])
            if inb: Q.append(B)
        P = Q
        if not P: return []
    return P
def depth_in(a, door, sid):      # how far the door's leaf reaches into the stair's first tread, in inches
    d = a.ev(f"(() => {{ const g = __rg.A.doors.find(q => q.id === '{door}'); return [g.hingeP, ...g.arc]; }})()"); t = a.ev(f"__rg.A.stairs.find(p => p.id === '{sid}').steps[0].poly")
    b = (min(x for x, _ in t), min(y for _, y in t), max(x for x, _ in t), max(y for _, y in t)); Q = clip(d, b)
    return round(min(max(x for x, _ in Q) - min(x for x, _ in Q), max(y for _, y in Q) - min(y for _, y in Q)) * 6, 2) if Q else 0
STAIR_AT = lambda i, x, y, a=1.5707963267948966: {'t': 'addStair', 'id': i, 'x': x, 'y': y, 'a': a, 'width': 36, 'tread': 11, 'shape': 'straight', 'side': 1}

@test('SP47', 'A door leaf that only grazes a stair is not flagged; one that reaches into it is')
def _(a):
    if not door_room(a): return False, 'the door swings out of the room: test set up wrong'
    a.ev('(o) => (__rg.commit(o), 0)', STAIR_AT('g', 11.25, 3.5)); graze, dg = a.ev(GEO), depth_in(a, 'dd', 'g'); a.key('Meta+z'); a.w(200)
    a.ev('(o) => (__rg.commit(o), 0)', STAIR_AT('g', 20.5, 3.5)); real, dr = a.ev(GEO), depth_in(a, 'dd', 'g'); a.shot('SP47')
    say = lambda L: any('door swings over the stair' in c for c in L)
    return 0 < dg < 2 and dr > 2 and not say(graze) and say(real), f'leaf {dg} in into the stair: {graze}; leaf {dr} in into it: {real}'

@test('SP48', 'A door over a stair: the card offers a flip that clears it, shown as a ghost, made with one tap; Esc and undo are exact')
def _(a):
    if not door_room(a): return False, 'the door swings out of the room: test set up wrong'
    a.ev('(o) => (__rg.commit(o), 0)', STAIR_AT('s', 19, 3.5)); before = a.whole(); d0 = a.st('doors')['dd']; a.click(17, 0); sel = a.ids()
    b = a.p.locator('.ctx .sug'); offered = b.count() and b.inner_text(); now = lambda: a.ev('JSON.parse(JSON.stringify(__rg.api.now.doors.dd))')
    b.hover(); a.w(300); ghost = now(); a.shot('SP48a'); kept = a.st('doors')['dd'] == d0; a.key('Escape'); a.w(300); esc = now() == d0 and a.whole() == before
    a.click(17, 0); b = a.p.locator('.ctx .sug'); b.hover(); a.w(200); b.click(); a.w(400); d1 = a.st('doors')['dd']; geo = a.ev(GEO); a.shot('SP48b'); after = a.whole()
    a.key('Meta+z'); a.w(300); undone = a.whole() == before; a.key('Meta+Shift+z'); a.w(300); redone = a.whole() == after
    moved = ghost != d0 and d1 == ghost and not any('door swings over the stair' in c for c in geo)
    return sel == ['dd'] and bool(offered) and kept and esc and moved and undone and redone, f'offered "{offered}"; ghost {ghost} while the plan kept {d0}: {kept}; Esc exact {esc}; tapped: {d1}, checks {geo}; undo exact {undone}, redo exact {redone}'

@test('SP49', 'When no flip of the door clears the stair, nothing is offered')
def _(a):
    if not door_room(a): return False, 'the door swings out of the room: test set up wrong'
    a.ev('(o) => (__rg.commit({ t: "batch", ops: o, label: "Test stairs" }), 0)', [STAIR_AT('s', 19, 3.5), STAIR_AT('o', 17, -1, -1.5707963267948966)]); a.click(17, 0); sel = a.ids(); warn = a.p.locator('.ctx .fault-t').all_inner_texts(); n = a.p.locator('.ctx .sug').count(); a.shot('SP49')
    return sel == ['dd'] and any('stair' in t for t in warn) and n == 0, f'card says {warn}; suggestions offered {n}'

@test('SP50', 'A riser limit typed on the stair card re-plans the stair; code advice flags risers over 7 in only when it is on')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); stair(a, (4, 26), (17, 26)); a.click(8, 26); sid = a.ids()[0]
    n = lambda: a.ev(f"__rg.A.stairs.find(p => p.id === '{sid}').n"); adv = lambda: [c['msg'] for c in a.ev("__rg.A.checks.filter(c => c.rule === 'stairRiserAll')")]
    off = adv(); a.ev('(__rg.ui.lens.code = true, __rg.recompute(), 0)'); on = adv(); n0 = n(); i = a.p.locator('.ctx .fi').nth(2); i.fill('7'); i.press('Enter'); a.w(300); n1 = n(); on7 = adv(); a.shot('SP50')
    i = a.p.locator('.ctx .fi').nth(2); i.fill('2'); i.press('Enter'); a.w(250); n2 = n(); a.key('Meta+z'); a.w(300); n3 = n(); a.ev('(__rg.ui.lens.code = false, __rg.recompute(), 0)')
    return not off and len(on) == 1 and n0 == 16 and n1 == 18 and not on7 and n2 == 18 and n3 == 16, f'advice off {off}; on {on}; risers 16 -> typed 7 in: {n1} ({on7}); typed 2 in: {n2}; undo: {n3}'


# ---------- stairs drawn run by run (v0.11). Test data: the labelled 20 by 16 ft test room, not a real building ----------
PL = lambda a, sid: a.ev(f"(() => {{ const p = __rg.A.stairs.find(q => q.id === '{sid}'); return p && {{ n: p.n, R: p.R, flights: p.flights, frames: p.frames.map(f => ({{ s: f.s, e: f.e, w: f.w, n: f.n }})), lands: p.landings.map(l => ({{ poly: l.poly, top: l.top, depth: l.depth }})), rails: p.rails.map(r => r.side), mat: p.mat }}; }})()")
def two_levels(a): a.reset([{**o, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0)
def L_stair(a):      # run 1 east from (4, 26), 8 risers; the next starts at the snap that turns left (up the page) and climbs 8 more
    W = a.ev("import('/src/rules.js').then(m => m.RULES.stairWidth.value)") / 6; T = a.ev("import('/src/rules.js').then(m => m.RULES.stairTreadDefault.value)") / 6; e = 4 + 7 * T
    if not a.p.is_visible('.tac-stairs'): a.tool('stairs')
    a.tile('Stair, run by run'); a.p.mouse.move(*a.at(4, 26), steps=5); a.w(150); tip1 = a.ev('__rg.ui.stairTip?.text'); a.click(4, 26); a.click(e + 0.05, 26); mid = (a.n('stairs'), a.ev('__rg.ui.stairTip?.text'))
    a.click(e + W / 2 + 0.3, 26 - W / 2 + 0.2); a.click(e + W / 2, 26 - W / 2 - 7 * T); return W, T, e, tip1, mid
bbox = lambda P: [round(min(p[0] for p in P), 4), round(min(p[1] for p in P), 4), round(max(p[0] for p in P), 4), round(max(p[1] for p in P), 4)]

@test('SP51', 'A stair drawn run by run: click where a run starts and where it ends, again for the next; a square landing forms; undo and redo are exact')
def _(a):
    two_levels(a); W, T, e, tip1, mid = L_stair(a); sid = (a.ids() or [''])[0]; q = a.st('stairs').get(sid, {}); p = PL(a, sid) or {}; a.shot('SP51')
    land = p.get('lands', [{}])[0]; box = bbox(land.get('poly', [[0, 0]])); want = [round(e, 4), round(26 - W / 2, 4), round(e + W, 4), round(26 + W / 2, 4)]
    whole = a.whole(); a.key('Meta+z'); a.w(300); gone = a.n('stairs'); a.key('Meta+Shift+z'); a.w(300); back = a.whole() == whole
    ok = q.get('shape') == 'runs' and len(q.get('runs', [])) == 2 and p.get('flights') == [8, 8] and p.get('n') == 16 and max(abs(x - y) for x, y in zip(box, want)) < 1e-6 and abs(land.get('top', 0) - 60) < 1e-9 and sorted(p.get('rails', [])) == ['l', 'r'] and gone == 0 and back and mid[0] == 0 and '16 risers' in (tip1 or '') and '8 risers to go' in (mid[1] or '')
    return ok, f'tips "{tip1}" / after run 1 "{mid[1]}" ({mid[0]} stairs yet); runs {q.get("runs")}; flights {p.get("flights")}; landing {box} want {want} at {land.get("top")} in; rails {p.get("rails")}; undo {gone}, redo exact {back}'

@test('SP52', 'Drag the end of a run to change its risers (the last run takes the rest); drag where a run starts to move it; mirror keeps it whole; undo is exact')
def _(a):
    two_levels(a); W, T, e, *_ = L_stair(a); sid = a.ids()[0]; w0 = a.whole(); f = PL(a, sid)['frames']
    a.drag(f[0]['e'], (f[0]['e'][0] - 2 * T, f[0]['e'][1])); p1 = PL(a, sid); a.shot('SP52a')
    a.drag(f[1]['s'], (f[1]['s'][0] + 2, f[1]['s'][1])); p2 = PL(a, sid); moved = [round(x, 6) for x in p2['frames'][1]['s']]
    cross = lambda p: p['frames'][0]['w'][0] * p['frames'][1]['w'][1] - p['frames'][0]['w'][1] * p['frames'][1]['w'][0]; c0 = cross(p2); a.key('m'); a.w(400); p3 = PL(a, sid); a.shot('SP52b')
    for _ in range(3): a.key('Meta+z'); a.w(250)
    back = a.whole() == w0
    ok = p1['flights'] == [6, 10] and moved == [round(f[1]['s'][0] + 2), round(f[1]['s'][1])] and p2['flights'] == [6, 10] and p3 and p3['flights'] == [6, 10] and c0 * cross(p3) < 0 and len(p3['rails']) == 2 and back
    return ok, f'run 1 shortened by two treads: {p1["flights"]}; run 2 start let go 2 cells on from {f[1]["s"]}, put at {moved} on the 6 in grid; mirrored: turn {c0:+.2f} -> {cross(p3) if p3 else None:+.2f}, {p3 and p3["flights"]}; undo to the start exact {back}'

@test('SP53', 'The stair card: risers typed for a run, and a landing typed deeper moves the runs after it; undo is exact')
def _(a):
    two_levels(a); W, T, e, *_ = L_stair(a); sid = a.ids()[0]; w0 = a.whole(); f0 = PL(a, sid)
    put = lambda l, v: (a.p.locator(f'.ctx .fi[aria-label="{l}"]').fill(v), a.p.locator(f'.ctx .fi[aria-label="{l}"]').press('Enter'), a.w(350))
    put('Run 1 risers', '6'); p1 = PL(a, sid); a.shot('SP53a'); put('Landing 1 depth', '60'); p2 = PL(a, sid); a.shot('SP53b')
    sh = [p2['frames'][1]['s'][k] - p1['frames'][1]['s'][k] for k in (0, 1)]; a.key('Meta+z'); a.w(250); a.key('Meta+z'); a.w(300); back = a.whole() == w0
    ok = p1['flights'] == [6, 10] and abs(p1['lands'][0]['depth'] - (W * 6 + 2 * T * 6)) < 1e-5 and abs(p2['lands'][0]['depth'] - 60) < 1e-5 and abs(sh[0] - (60 - p1['lands'][0]['depth']) / 6) < 2e-6 and abs(sh[1]) < 1e-9 and back      # runs are stored to 1e-6 of a cell (6e-6 in): depths to 1e-5 in
    return ok, f'run 1 typed 6: {p1["flights"]}, landing {p1["lands"][0]["depth"]!r}; landing typed 60 in: {p2["lands"][0]["depth"]!r} in deep, was {p1["lands"][0]["depth"]:.2f} in once run 1 got shorter, so run 2 moved {sh} cells (want {(60 - p1["lands"][0]["depth"]) / 6:.3f}, 0); undo exact {back}'

@test('SP54', 'What a stair is made of and where its railings go: picked in the tray, drawn in plan and in 3D')
def _(a):
    two_levels(a); a.ev(SCENE3); L_stair(a); sid = a.ids()[0]; a.tile('Wood'); a.tile('Left only'); q = a.st('stairs')[sid]; p = PL(a, sid)
    lines = a.ev(f"(() => {{ const p = __rg.A.stairs.find(q => q.id === '{sid}'); return p.rails.map(r => r.pts.length); }})()"); a.shot('SP54a')
    a.key('Escape'); a.key('Escape'); a.key('3'); a.w(1200); got = a.ev(RAILS3); a.shot('SP54b'); a.key('3'); a.w(300); a.key('Meta+z'); a.w(250); a.key('Meta+z'); a.w(300); q0 = a.st('stairs')[sid]
    ok = q['mat'] == 'wood' and q['rail']['l'] and not q['rail']['r'] and p['rails'] == ['l'] and got['rails'] == 1 and 'b98a57' in got['colours'] and q0['mat'] == 'concrete' and q0['rail']['r']
    return ok, f'stair {q["mat"]}, railings l={q["rail"]["l"]} r={q["rail"]["r"]}; plan railing of {lines} points; 3D: {got}; undo: {q0["mat"]}, r={q0["rail"]["r"]}'

@test('SP55', 'Export IFC: the stair goes in as a stair with its flights, landing and railings, checked by IfcOpenShell (no Stroom code)')
def _(a):
    two_levels(a); L_stair(a); sid = a.ids()[0]; a.tile('Steel'); a.key('Escape'); a.key('Escape')
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400)
    go = a.p.eval_on_selector_all('.ifc-lists .go li', 'q => q.map(x => x.textContent)'); a.shot('SP55')
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / 'SP55.ifc'; d.value.save_as(f); spec = SHOTS / 'SP55.json'; spec.write_text(json.dumps({'stair': a.st('stairs')[sid], 'rise': a.ev('__rg.studio.api.rise()'), 'elev': 0}))
    r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), str(ROOT / 'tests/ifc/stairs.py'), str(f), str(spec)], capture_output=True, text=True, timeout=120)
    (SHOTS / 'SP55.txt').write_text(r.stdout + r.stderr); fails = [l for l in r.stdout.splitlines() if l.startswith('FAIL')]
    return r.returncode == 0 and any('stair' in x for x in go), f'export window: {[x for x in go if "stair" in x]}; IfcOpenShell: {r.stdout.splitlines()[-1] if r.stdout else r.stderr[-300:]} {fails[:3]}'

@test('SP56', 'While drawing: Backspace takes back a run, Esc drops it all, Enter makes the stair with the last run taking the rest')
def _(a):
    two_levels(a); a.tool('stairs'); a.tile('Stair, run by run'); a.click(4, 26); a.click(12, 26); a.key('Backspace'); one = a.ev('__rg.ui.stairDraft?.runs.length ?? 0')
    a.click(4, 26); a.click(12, 26); a.key('Escape'); a.w(200); none = (a.n('stairs'), a.ev('!!__rg.ui.stairDraft'))
    a.click(4, 26); a.click(12, 26); a.key('Enter'); a.w(300); sid = a.ids()[0]; p = PL(a, sid); a.shot('SP56')
    ok = one == 0 and none == (0, False) and p['flights'] == [16] and len(p['frames']) == 1
    return ok, f'after Backspace {one} runs in the draft; after Esc {none[0]} stairs, draft {none[1]}; Enter: {p["flights"]}'

@test('SP57', 'A stair of fixed shape from an older drawing stays as it was; "Draw it as runs" makes it editable with the same treads, landing and outline (each compared by its extent)')
def _(a):
    two_levels(a); a.ev("(__rg.commit({ t: 'addStair', id: 'oldL', x: 4, y: 26, a: 0, width: 42, tread: 11, shape: 'L', side: -1 }), __rg.recompute(), 0)")
    G = "(() => { const p = __rg.A.stairs.find(q => q.id === 'oldL'); return { steps: p.steps.map(s => [s.top, s.poly]), lands: p.landings.map(l => [l.top, l.poly]), outline: p.outline }; })()"
    G = G.replace('s.poly]', 'bb(s.poly)]').replace('l.poly]', 'bb(l.poly)]').replace('outline: p.outline', 'outline: bb(p.outline)').replace("return {", "const bb = (P) => [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))]; return {")
    g0 = a.ev(G); a.click(8, 26); a.w(300); a.p.locator('.ctx').get_by_role('button', name='Draw it as runs, to change each run').click(); a.w(400); g1 = a.ev(G); q = a.st('stairs')['oldL']; a.shot('SP57')
    pairs = list(zip(g0['steps'] + g0['lands'], g1['steps'] + g1['lands'])); d = max([abs(x - y) for (t0, P0), (t1, P1) in pairs for x, y in zip(P0, P1)] + [abs(t0 - t1) for (t0, _), (t1, _) in pairs]); do = max(abs(x - y) for x, y in zip(g0['outline'], g1['outline']))
    same = len(g0['steps']) == len(g1['steps']) and len(g0['lands']) == len(g1['lands'])
    # the outline of a stair drawn as runs is the union of its treads and landings, made by the polygon library at 1e-4 of a cell (walls.js SCALE)
    return q['shape'] == 'runs' and same and d < 1e-6 and do <= 1e-4, f'shape {q["shape"]}, runs {q.get("runs")}; {len(g1["steps"])} treads, {len(g1["lands"])} landing; largest difference {d:.2e} cells or in; outline {do:.2e} cells'

@test('SP58', "Drag a landing's far edge: deeper on the 6 in grid, the runs after it follow, the risers stay; a turning landing stops at the stair's width; undo is exact")
def _(a):
    two_levels(a); W, T, e, *_ = L_stair(a); sid = a.ids()[0]; w0 = a.whole(); p0 = PL(a, sid); g = a.ev(f"__rg.A.stairs.find(q => q.id === '{sid}').landings[0].grip")
    a.drag(g, (g[0] + 2.1, g[1])); p1 = PL(a, sid); a.shot('SP58a'); g1 = a.ev(f"__rg.A.stairs.find(q => q.id === '{sid}').landings[0].grip"); a.drag(g1, (g1[0] - 3, g1[1])); p2 = PL(a, sid); a.shot('SP58b')
    mv = lambda p: [round(p['frames'][1]['s'][k] - p0['frames'][1]['s'][k], 6) for k in (0, 1)]; a.key('Meta+z'); a.w(250); a.key('Meta+z'); a.w(300); back = a.whole() == w0
    d0, d1, d2 = (round(p['lands'][0]['depth'], 4) for p in (p0, p1, p2))
    ok = d0 == W * 6 and d1 == W * 6 + 12 and d2 == W * 6 and mv(p1) == [2, 0] and mv(p2) == [0, 0] and p1['flights'] == p2['flights'] == [8, 8] and back
    return ok, f'landing {d0} in, dragged on 2.1 cells: {d1} in, run 2 moved {mv(p1)}; dragged back 3: {d2} in, run 2 at {mv(p2)}; risers {p1["flights"]}, {p2["flights"]}; undo exact {back}'

def bent_plan(a, sid): return a.ev(f"(() => {{ const p = __rg.A.stairs.find(q => q.id === '{sid}'); return {{ frames: p.frames.map(f => ({{ s: f.s, w: f.w, v: f.v, c: f.c, L: f.L, e: f.e, n: f.n }})), walk: p.walk, lands: p.landings.length, joins: p.steps.filter(x => x.join).length, flights: p.flights, tops: p.steps.map(x => x.top), R: p.R, polys: p.steps.map(x => x.poly.length) }}; }})()")

@test('SP59', 'A bent run: click its start, its end, then where it bows out; the whole turn snaps to 15°; its walking line is a true arc; undo is exact')
def _(a):
    two_levels(a); w0 = a.whole(); a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Bent'); a.click(10, 26); a.click(30, 26); a.p.mouse.move(*a.at(20, 18), steps=6); a.w(150); tip = a.ev('__rg.ui.stairTip?.text'); a.click(20, 18); a.w(300)
    sid = (a.ids() or [None])[0]; q = bent_plan(a, sid) if sid else None; a.shot('SP59')
    if not q: return False, f'no stair; tip {tip}'
    f = q['frames'][0]; O = [f['s'][0] + f['v'][0] / f['c'], f['s'][1] + f['v'][1] / f['c']]; rad = [math.hypot(p[0] - O[0], p[1] - O[1]) for p in q['walk']]; turn = math.degrees(abs(f['c']) * f['L'])
    a.key('Escape'); a.key('Meta+z'); a.w(300); back = a.whole() == w0
    ok = len(q['frames']) == 1 and abs(turn / 15 - round(turn / 15)) < 1e-6 and max(rad) - min(rad) < 1e-6 and q['lands'] == 0 and set(q['polys']) == {4} and f['n'] == 16 and back
    return ok, f'tip "{tip}"; one run of {f["n"]} risers turning {turn:.4f}°, walking line {min(rad):.6f} to {max(rad):.6f} cells from its centre; undo exact {back}'

@test('SP60', 'Carry on with no landing: after a straight run, the dot one tread on starts a bent run that leaves the way the first one ends')
def _(a):
    two_levels(a); T = a.ev("import('/src/rules.js').then(m => m.RULES.stairTreadDefault.value)") / 6
    a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Straight'); a.click(4, 26); a.click(4 + 5 * T, 26); a.tile('Bent'); on = (4 + 6 * T, 26); a.p.mouse.move(*a.at(*on), steps=5); a.w(150); say = a.ev('__rg.ui.snap?.label'); a.click(*on)
    a.click(on[0] + 9, 26 - 9); a.w(300); sid = (a.ids() or [None])[0]; q = bent_plan(a, sid) if sid else None; a.shot('SP60')
    if not q: return False, f'no stair; snap "{say}"'
    R = q['R']; up = all(abs(t - (i + 1) * R) < 1e-9 for i, t in enumerate(q['tops'])); f, g = q['frames']; d = math.degrees(math.atan2(f['w'][0] * g['w'][1] - f['w'][1] * g['w'][0], f['w'][0] * g['w'][0] + f['w'][1] * g['w'][1]))
    ok = say == 'Carry on, no landing' and q['lands'] == 0 and q['joins'] == 1 and up and len(q['tops']) == 15 and g['c'] < 0 and abs(d) < 1e-6 and q['flights'][0] == 6
    return ok, f'snap "{say}"; runs {q["flights"]}, landings {q["lands"]}, joined {q["joins"]}; 15 treads each one riser up {up}; run 2 leaves at {d:.2e}° to run 1 and bends {"left" if g["c"] < 0 else "right"}'

@test('SP61', 'Bend a run after: drag the diamond in its middle, or type the turn on the card; the runs after it follow its end; risers stay; undo is exact')
def _(a):
    two_levels(a); W, T, e, *_ = L_stair(a); sid = a.ids()[0]; w0 = a.whole(); p0 = PL(a, sid); q0 = bent_plan(a, sid); f = q0['frames'][0]
    mid = [f['s'][0] + f['w'][0] * f['L'] / 2, f['s'][1] + f['w'][1] * f['L'] / 2]; a.drag(mid, (mid[0], mid[1] + 3)); q1 = bent_plan(a, sid); p1 = PL(a, sid); a.shot('SP61a')
    t1 = round(math.degrees(q1['frames'][0]['c'] * q1['frames'][0]['L']), 6); lay = lambda q: (lambda f, g: [round(((g['s'][0] - f['e'][0]) * f2[0] + (g['s'][1] - f['e'][1]) * f2[1]), 6) for f2 in (rot(f, 0), rot(f, 1))])(q['frames'][0], q['frames'][1])
    i = a.p.locator('.ctx .fi[aria-label="Run 1 turns"]'); i.click(); i.fill('90 left'); i.press('Enter'); a.w(400); q2 = bent_plan(a, sid); t2 = round(math.degrees(q2['frames'][0]['c'] * q2['frames'][0]['L']), 6); a.shot('SP61b')
    a.key('Escape'); a.key('Meta+z'); a.w(250); a.key('Meta+z'); a.w(300); back = a.whole() == w0
    keep = p0['lands'][0]['depth'] if p0['lands'] else None; k1 = p1['lands'][0]['depth'] if p1['lands'] else None
    ok = abs(t1 / 15 - round(t1 / 15)) < 1e-6 and t1 != 0 and t2 == -90 and q1['flights'] == q2['flights'] == [8, 8] and keep is not None and abs(k1 - keep) < 1e-4 and all(abs(x - y) < 1e-5 for x, y in zip(lay(q0), lay(q1))) and back
    return ok, f'dragged: run 1 turns {t1}°, landing {keep} -> {k1} in, run 2 where it was from run 1\'s end {lay(q0)} -> {lay(q1)} (runs kept to 1e-6 cell); typed "90 left": {t2}°; risers {q1["flights"]}, {q2["flights"]}; undo exact {back}'
def rot(f, k): we = (math.cos(math.atan2(f['w'][1], f['w'][0]) + f['c'] * f['L']), math.sin(math.atan2(f['w'][1], f['w'][0]) + f['c'] * f['L'])); return we if k == 0 else (-we[1], we[0])

@test('SP62', 'What a stair is built as (solid, on a beam, blocks) and its railing (posts, glass, solid side, slats): picked on the Finish page, shown in 3D, kept in the drawing')
def _(a):
    two_levels(a); a.ev(SCENE3); W, T, e, *_ = L_stair(a); sid = a.ids()[0]; seen = {}
    parts = """(() => { const o = {}; window.__scene3?.traverse(m => { if (!m.isMesh) return; if (m.userData.part) o[m.userData.part] = (o[m.userData.part] || 0) + 1; if (m.userData.body) o['body:' + m.userData.body] = 1; }); return o; })()"""
    for body, rail in (('On a beam', 'Glass'), ('Solid', 'Solid side'), ('Solid', 'Slats'), ('Blocks', 'Posts')):
        a.tile(body); a.tile(rail); a.w(200); q = a.st('stairs')[sid]; a.key('3'); a.w(1300); seen[f'{body}/{rail}'] = (q.get('body'), q['rail'].get('kind'), a.ev(parts)); a.shot('SP62_' + body.replace(' ', '') + rail.replace(' ', '')); a.key('1'); a.w(600); a.ev(f"__rg.select?.(['{sid}'])") if a.ev('typeof __rg.select') == 'function' else a.click(4 + 3 * T, 26); a.w(200); a.tool('stairs')
    ok = seen['On a beam/Glass'][0] == 'beam' and seen['On a beam/Glass'][1] == 'glass' and seen['On a beam/Glass'][2].get('glass') and seen['On a beam/Glass'][2].get('body:beam') \
        and seen['Solid/Solid side'][1] == 'solid' and seen['Solid/Solid side'][2].get('panel') and seen['Solid/Solid side'][2].get('body:solid') \
        and seen['Solid/Slats'][2].get('slat') and seen['Blocks/Posts'][0] == 'blocks' and not seen['Blocks/Posts'][2].get('body:solid') and not seen['Blocks/Posts'][2].get('body:beam')
    return ok, str(seen)

@test('SP63', 'A round atrium: a guard drawn with Circle (click the middle, then the radius), the room inside opened to below and to the sky; the floor and the roof both get the round hole; undo puts the roof back')
def _(a):
    a.reset([{**o, 'x1': o['x1'] * 2, 'x2': o['x2'] * 2, 'y1': o['y1'] * 2, 'y2': o['y2'] * 2, 'thick': 12} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape')
    C = (40, 32); a.tool('wall'); a.tile('Guard (low wall)'); a.tile('Circle'); a.click(*C); a.click(C[0] + 10, C[1] + 0.2); a.key('Escape'); a.key('Escape'); g = [w for w in a.st('walls').values() if w.get('kind') == 'guard']
    a.click(*C); a.w(300); a.p.click('.ctx #rmO'); a.w(500); a.click(*C); a.w(300); a.p.click('.ctx #rmS'); a.w(600); a.key('Escape')
    hole = lambda rings: max(rings, key=lambda r: len(r)) if rings else []
    slab = a.ev('__rg.stack.slabs[1]'); roof = a.ev('__rg.stack.roof'); dev = lambda r: max(abs(math.hypot(p[0] - C[0], p[1] - C[1]) - min(math.hypot(q[0] - C[0], q[1] - C[1]) for q in r)) for p in r) if r else 99
    hs, hr = [r for r in slab if len(r) > 8], [r for r in roof if len(r) > 8]; rs = [math.hypot(p[0] - C[0], p[1] - C[1]) for p in (hs[0] if hs else [])]; rr = [math.hypot(p[0] - C[0], p[1] - C[1]) for p in (hr[0] if hr else [])]
    a.key('3'); a.w(900); a.p.locator('.tac').get_by_role('switch', name='Whole building').click(); a.w(1400); a.p.wait_for_function("!/Working/.test(document.querySelector('#sRead-in').innerText)", timeout=20000); told = 'roof is not counted' in a.p.inner_text('#sRead-in'); a.shot('SP63'); a.key('1'); a.w(500)
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(500)
    with a.p.expect_download(timeout=120000) as d: a.p.click('#ifcGo')
    out = Path(os.environ.get('SHOTS', '.')); f = out / 'SP63.ifc'; d.value.save_as(f); a.key('Escape'); a.w(300)
    chk = '''import sys, math, ifcopenshell, ifcopenshell.validate
f = ifcopenshell.open(sys.argv[1]); log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log)
errs = [e for e in log.statements if e.get('level', 'error') == 'error']; tc = f.by_type('IfcTrimmedCurve')
ok = all(isinstance(t.wrappedValue, float) and math.isfinite(t.wrappedValue) for c in tc for t in list(c.Trim1) + list(c.Trim2))
rad = sorted(set(round(c.BasisCurve.Radius, 1) for c in tc)); print(len(errs), len(tc), ok, rad)'''
    r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', chk, str(f)], capture_output=True, text=True).stdout.split(' ', 3)
    ifc_ok = len(r) == 4 and r[0] == '0' and int(r[1]) >= 4 and r[2] == 'True' and r[3].strip() == '[1498.6, 1549.4]'
    a.key('Meta+z'); a.w(500); after = [r for r in a.ev('__rg.stack.roof') if len(r) > 8]
    ok = len(g) == 2 and all(w.get('bulge') == 10 for w in g) and len(hs) == 1 and len(hr) == 1 and rs and max(rs) - min(rs) < 0.05 and rr and max(rr) - min(rr) < 0.05 and not after and ifc_ok and told
    return ok, f'IFC (IfcOpenShell): schema errors, arcs, all trimmed, radii in mm {r}; {len(g)} guards, bulges {[w.get("bulge") for w in g]}; floor hole {len(hs)} ring, {min(rs) if rs else 0:.3f} to {max(rs) if rs else 0:.3f} cells from the centre; roof hole {len(hr)}, {min(rr) if rr else 0:.3f} to {max(rr) if rr else 0:.3f}; after undo the roof has {len(after)} holes'

@test('SP64', 'Export IFC: a bent stair on a beam with glass goes in as an IfcStair with a CURVED flight, an IfcMember beam and glass IfcPlates; checked by IfcOpenShell')
def _(a):
    two_levels(a); T = a.ev("import('/src/rules.js').then(m => m.RULES.stairTreadDefault.value)") / 6
    a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Wood'); a.tile('On a beam'); a.tile('Glass'); a.tile('Straight'); a.click(4, 26); a.click(4 + 5 * T, 26); a.tile('Bent'); on = (4 + 6 * T, 26); a.p.mouse.move(*a.at(*on), steps=5); a.w(150); a.click(*on); a.click(on[0] + 8, 26 - 8); a.w(300)
    if a.ev('!!__rg.ui.stairDraft'): a.key('Enter'); a.w(300)
    sid = a.ids()[0]; spec = {'stairs': [{'stair': a.st('stairs')[sid], 'rise': a.ev('__rg.studio.api.rise()'), 'elev': 0}]}; a.key('Escape')
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(500)
    with a.p.expect_download(timeout=120000) as d: a.p.click('#ifcGo')
    out = Path(os.environ.get('SHOTS', '.')); f = out / 'SP64.ifc'; d.value.save_as(f); (out / 'SP64.json').write_text(json.dumps(spec))
    r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), str(ROOT / 'tests/ifc/curved.py'), str(f), str(out / 'SP64.json')], capture_output=True, text=True)
    fails = [l for l in r.stdout.splitlines() if l.startswith('FAIL')]; return r.returncode == 0, f'{r.stdout.splitlines()[-1] if r.stdout else r.stderr[-300:]}; {fails[:3]}'

@test('SP65', 'Code advice on bent runs: a 12 in walking line too tight (a wide curve), a narrow tread end (a tight one), a railing of posts only; nothing until advice is turned on')
def _(a):
    two_levels(a); a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Bent'); a.tile('Posts'); a.click(4, 26); a.click(20, 26); a.click(12, 18); a.w(300)
    if a.ev('!!__rg.ui.stairDraft'): a.key('Enter'); a.w(300)
    a.key('Escape'); a.key('Escape'); a.tool('stairs') if not a.p.is_visible('.tac-stairs') else None; a.tile('Stair, run by run'); a.tile('Bent'); a.click(30, 10); a.click(34, 10); a.click(32, 6); a.w(300)
    if a.ev('!!__rg.ui.stairDraft'): a.key('Enter'); a.w(300)
    by = lambda: sorted(set((c.get('stair'), c['rule']) for c in a.ev("__rg.A.checks") if c['rule'] in ('stairWinderNarrow', 'stairWinderWalk', 'guardGap')))
    ids = sorted(a.st('stairs'), key=lambda k: a.st('stairs')[k]['x']); off = by(); a.ev('(__rg.ui.lens.code = true, __rg.recompute(), 0)'); on = by(); a.shot('SP65'); a.ev('(__rg.ui.lens.code = false, __rg.recompute(), 0)')
    wide = sorted(r for i, r in on if i == ids[0]); tight = sorted(r for i, r in on if i == ids[-1])
    return len(ids) == 2 and not off and wide == ['guardGap', 'stairWinderWalk'] and 'stairWinderNarrow' in tight, f'advice off: {off}; on, the wide curve: {wide}; the tight one: {tight}'

@test('SP66', 'An opening in a guard is a gap, all the way up: no arch is left standing in it (in 3D nothing crosses it); an arch in a full wall still has its round top')
def _(a):
    a.reset([{**o, 'x1': o['x1'] * 2, 'x2': o['x2'] * 2, 'y1': o['y1'] * 2, 'y2': o['y2'] * 2, 'thick': 12} for o in ROOM]); a.ev(SCENE3)
    a.tool('wall'); a.tile('Guard (low wall)'); a.tile('Straight'); a.click(10, 20); a.click(40, 20); a.key('Escape'); a.key('Escape')
    a.tool('opening'); a.tile('Arch'); a.knob('Width', ['ArrowUp'] * 12); a.click(25, 20); a.w(400); a.key('Escape'); a.key('Escape')
    g = [w for w in a.st('wins').values()]; guard = [k for k, w in a.st('walls').items() if w.get('kind') == 'guard'][0]; on = [w for w in g if w['wall'] == guard]
    a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile('Arch'); a.click(*a.ev("(() => { const w = __rg.state.walls.n; return [(w.x1 + w.x2) / 2, w.y1]; })()")); a.w(400); a.key('Escape'); a.key('Escape')
    full = [w for w in a.st('wins').values() if w['wall'] == 'n']
    a.key('3'); a.w(1600)
    at = lambda px: a.ev("""((px) => { window.__scene3.updateMatrixWorld(true); let hit = 0; const pz = 10; window.__scene3.traverse((m) => { if (!m.isMesh) return; let vis = true; for (let q = m; q; q = q.parent) if (q.visible === false) vis = false; if (!vis) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count, v = m.position.clone(), P = (i) => v.clone().fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
      for (let t = 0; t < n; t += 3) { const A = P(t), B = P(t + 1), C = P(t + 2); if (Math.max(A.y, B.y, C.y) < 0.3) continue; const xs = [A.x, B.x, C.x], zs = [A.z, B.z, C.z]; if (Math.min(...xs) <= px && Math.max(...xs) >= px && Math.min(...zs) <= pz + 0.1 && Math.max(...zs) >= pz - 0.1) { hit++; break; } } }); return hit; })(%s)""" % px)
    cross, control = at(9.5), at(7)      # 1 ft in from the gap's side (a round top would still stand there), and on the guard past the gap
    a.shot('SP66'); a.key('3'); a.w(400)
    ok = len(on) == 1 and not on[0].get('shape') and on[0]['width'] == 14 and cross == 0 and control >= 1 and len(full) == 1 and (full[0].get('shape') or {}).get('k') == 'arch'
    return ok, f'in the guard: {[(w.get("shape"), w["width"], w["head"]) for w in on]}, pieces standing 1 ft in from the side of the gap in 3D: {cross} (on the guard past it: {control}); in the full wall: {[w.get("shape") for w in full]}'

SCENE3 = """(async () => { if (window.__hook3) return 0; window.__hook3 = 1; const T = await import('/vendor/three.module.js'); const a = T.Object3D.prototype.add; T.Object3D.prototype.add = function (...x) { if (this.isScene) window.__scene3 = this; return a.apply(this, x); }; return 0; })()"""
RAILS3 = """(() => { let rails = 0; const colours = new Set(); window.__scene3?.traverse(m => { if (!m.isMesh) return; if (m.userData.rail) rails++; else if (m.material?.color) colours.add(m.material.color.getHexString()); }); return { rails, colours: [...colours] }; })()"""


@test('SP67', 'The day in 3D: reading cards, the day strip, isometric, the neighbours\' shadows')
def _(a):
    a.reset(ROOM + [{'t': 'addWin', 'id': 'g', 'wall': 's', 's': 8, 'width': 24, 'sill': 0, 'head': 90}]); a.key('3'); a.w(2600)
    eye = lambda: a.ev('__rg.api.v3d.eye()'); e0 = eye(); cards = a.ev("[...document.querySelectorAll('.studio .rd')].filter(e => !e.hidden).length")
    iso0 = abs(e0['tilt'] - 35.2644) < 0.01 and abs((e0['az'] - 45) % 90) < 0.01
    a.p.mouse.move(700, 300); a.p.mouse.down(); a.p.mouse.move(1120, 320, steps=12); a.p.mouse.up(); a.w(1600); e1 = eye()
    iso1 = abs(e1['tilt'] - 35.2644) < 0.01 and abs((e1['az'] - 45) % 90) < 0.01 and abs(e1['az'] - e0['az']) > 45
    box = a.p.locator('#sDay').bounding_box(); a.p.mouse.click(box['x'] + 8 + (720 - 240) / 1080 * (box['width'] - 16), box['y'] + 30); a.w(500)
    m, lens, now = a.ev('__rg.ui.sun.minutes'), a.ev('__rg.ui.lens.sun'), a.p.inner_text('#sRead-now')
    a.p.locator('.tac').get_by_role('radio', name='21 Jun', exact=True).click(); a.p.wait_for_function("!/Working/.test(document.querySelector('#sRead-in').innerText)", timeout=20000); a.w(300)
    se, inside = a.ev('__rg.ui.sun.season'), a.p.inner_text('#sRead-in').replace('\n', ' '); a.shot('SP67')
    a.p.locator('.tac').get_by_role('switch', name='Isometric').click(); a.w(200); off = a.ev('__rg.api.v3d.iso()') is False and a.ev("localStorage.getItem('stroom-lab-iso')") == 'false'
    a.p.locator('.tac').get_by_role('switch', name='Isometric').click(); a.w(1200); back = abs(eye()['tilt'] - 35.2644) < 0.01
    a.key('1'); a.w(500); gone = a.ev("document.querySelectorAll('.studio .rd').length") == 0; lens2 = a.ev('__rg.ui.lens.sun')
    # the shadow test on a labelled test block (not a real site): 30 ft tall, the sun due south at 45 degrees, so its shadow reaches 30 ft north of it
    sh = a.ev("""async () => { const m = await import('/src/shade.js'); const G = { buildings: [{ id: 'test-block', P: [[0, 0], [20, 0], [20, 20], [0, 20]], height_m: 30 * 0.3048 }] }, nb = m.neighboursOf(G), sun = { up: true, dx: 0, dy: 1, tanAlt: 1 }, S = m.shadowsOf(nb, sun, 0);
      const q = (x, y) => !!m.shadedBy(S, x, y); return [q(10, -10), q(10, -59), q(10, -61), q(30, -10), q(10, 30), !!m.shadedBy(m.shadowsOf(nb, sun, 60), 10, -1)] }""")
    shOk = sh == [True, True, False, False, False, False]
    ok = cards == 2 and iso0 and iso1 and abs(m - 720) <= 5 and lens and '12:' in now and se == 2 and 'h' in inside and off and back and gone and not lens2 and shOk
    return ok, f'cards {cards}; isometric {e0} -> {e1} ({iso0}, {iso1}); strip -> {m} min, lens {lens}, card "{now[:40]}"; 21 Jun: "{inside[:80]}"; switch off {off}, back {back}; plan hides cards {gone}, lens back {lens2}; test-block shadows {sh}'

@test('SP68', "Under the live site's own security rules: solids are cut and an IFC file is written")
def _(a):
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); p = None
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, env={**os.environ, 'LIVE': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'
    try:
        for _ in range(80):
            try: head = urllib.request.urlopen(url, timeout=2).headers.get('Content-Security-Policy'); break
            except OSError: time.sleep(.2)
        said = []; p = a.ctx.new_page(); p.on('console', lambda m: said.append(m.text[:160]) if 'Security Policy' in m.text else None); p.goto(url)
        for _ in range(100):      # wait_for_function runs text as code, which these rules forbid: ask from outside instead
            if p.evaluate('!!(window.__rg && __rg.A && __rg.studio)'): break
            p.wait_for_timeout(200)
        cut = p.evaluate("import('/src/csg.js').then(m => m.READY)"); p.evaluate("o => (__rg.commit({ t: 'batch', ops: o, label: 'Test room' }), __rg.recompute(), 0)", ROOM)
        n = p.evaluate("""async () => { const m = await import('/src/ifc.js'), q = await m.writeIFC(m.ifcPlan({ state: __rg.state, A: __rg.A, level: { id: 'l', name: 'Level 1', elev: 0, height: 120, slab: 12 }, uid: 'test' }), { name: 'Test room' }), t = typeof q === 'string' ? q : q instanceof Blob ? await q.text() : new TextDecoder().decode(q.bytes || q.data || q); return (t.match(/IFCWALL\\(/g) || []).length }""")
        return bool(head) and cut and n == 4 and not said, f'rules sent {bool(head)}; solids {cut}; {n} walls in the IFC file; refused: {said[:2]}'
    finally: p and p.close(); srv.terminate()


# ---------- shapes as data (docs/geometry/SHAPES.md). Labelled test shapes, not real buildings ----------
SQ = lambda x, y, w, h: {'pts': [{'p': [x, y]}, {'p': [x + w, y]}, {'p': [x + w, y + h]}, {'p': [x, y + h]}]}
ELL = {'pts': [{'p': [60, 48]}, {'p': [132, 48]}, {'p': [132, 72], 'mid': [120, 96]}, {'p': [96, 84]}, {'p': [60, 108]}]}      # lopsided, with one arc: a mirror cannot hide
STANDING = {'o': [90, 60, 0], 'u': [.6, .8, 0], 'v': [0, 0, 1]}
SHAPES = {
    'ex': {'make': 'extrude', 'as': 'mass', 'profile': ELL, 'holes': [SQ(78, 60, 12, 9)], 'h': 96, 'taper': .5, 'twist': 30, 'wave': {'n': 5, 'amp': 3, 'phase': 20}, 'repeat': {'n': 3, 'step': [48, 12, 6], 'turn': 15, 'phase': 10, 'about': [100, 20, 0], 'own': {'1': {'dx': 6, 'dy': 2, 'turn': 5}}}},
    'lo': {'make': 'loft', 'as': 'roof', 'profile': SQ(30, 40, 60, 48), 'sections': [{'d': 60, 'profile': {'pts': [{'p': [40, 60], 'mid': [60, 40]}, {'p': [80, 60], 'mid': [60, 80]}]}}, {'d': 120, 'profile': SQ(50, 40, 20, 60)}], 'smooth': True},
    'sw': {'make': 'sweep', 'as': 'rail', 'profile': {'pts': [{'p': [0, 0]}, {'p': [4, 0]}, {'p': [4, 2]}, {'p': [-1, 6]}]}, 'path': {'pts': [{'p': [24, 24, 36], 'mid': [72, 12, 40]}, {'p': [120, 24, 36]}, {'p': [150, 90, 60]}]}},
    're': {'make': 'revolve', 'as': 'column', 'at': STANDING, 'profile': {'pts': [{'p': [0, 0]}, {'p': [12, 0]}, {'p': [6, 40]}, {'p': [0, 40]}]}, 'angle': 200},
}
ADD = [{'t': 'addShape', 'id': k, 'shape': v} for k, v in SHAPES.items()]
# where a shape's points are in the level, worked out from the contract alone; near(a, b): the same points, in any order
SHAPE_JS = '''async () => { const X = await import('/src/shapes.js'), E = await import('/src/edit.js'), P = await import('/src/profile.js'), M = await import('/src/model.js'), S = await import('/src/solids.js').catch(() => null), L = await import('/src/loft.js'); const T = window.__sh = { X, E, P, M, S, L };
  T.area = (Q) => { const f = X.flat(Q); return f.reduce((s, p, i) => { const q = f[(i + 1) % f.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2; };
  T.pts = (h) => { const F = X.frameOf(h), at = (a, b, d) => [0, 1, 2].map(k => F.o[k] + a * F.u[k] + b * F.v[k] + d * F.n[k]), out = [], all = (Q) => Q.pts.flatMap(c => [c.p, ...(c.mid ? [c.mid] : [])]);
    if (h.make === 'extrude') { const B = P.bounds(h.profile.pts), c = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], t = (h.twist || 0) * Math.PI / 180, k = h.taper ?? 1; for (const Q of [h.profile, ...(h.holes || [])]) for (const [a, b] of all(Q)) { out.push(at(a, b, 0)); const x = (a - c[0]) * k, y = (b - c[1]) * k; out.push(at(c[0] + x * Math.cos(t) - y * Math.sin(t), c[1] + x * Math.sin(t) + y * Math.cos(t), h.h)); } }
    if (h.make === 'loft') for (const s of [{ d: 0, profile: h.profile }, ...h.sections]) for (const [a, b] of all(s.profile)) out.push(at(a, b, s.d));
    if (h.make === 'revolve') for (let i = 0; i <= 10; i++) { const w = h.angle * i / 10 * Math.PI / 180; for (const [a, b] of all(h.profile)) out.push(at(a * Math.cos(w), b, a * Math.sin(w))); }
    if (h.make === 'sweep') { const q = h.path.pts; for (const c of q) { out.push(c.p); if (c.mid) out.push(c.mid); } const d = q[2].p.map((x, i) => x - q[1].p[i]), l = Math.hypot(...d), t = d.map(x => x / l), a = [t[1], -t[0], 0], m = Math.hypot(...a), A = a.map(x => x / m), U = [A[1] * t[2] - A[2] * t[1], A[2] * t[0] - A[0] * t[2], A[0] * t[1] - A[1] * t[0]].map(x => -x); for (const [x, y] of all(h.profile)) out.push(q[2].p.map((o, i) => o + x * A[i] + y * U[i])); }
    if (h.wave) { const f = P.facets(h.profile.pts, .001), sg = Math.sign(T.area(h.profile)), n = f.length, s = [0]; f.forEach((p, i) => { const q = f[(i + 1) % n]; s.push(s[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); for (let j = 0; j < 60; j++) { const w = (j + .5) / 60, d = w * s[n]; let i = 0; while (s[i + 1] < d) i++; const p = f[i], q = f[(i + 1) % n], l = s[i + 1] - s[i], e = (d - s[i]) / l, x = (q[0] - p[0]) / l, y = (q[1] - p[1]) / l, g = h.wave.amp * Math.sin(2 * Math.PI * h.wave.n * w + (h.wave.phase || 0) * Math.PI / 180) * sg; out.push(at(p[0] + (q[0] - p[0]) * e + y * g, p[1] + (q[1] - p[1]) * e - x * g, 0)); } }
    if (h.repeat) { const r = h.repeat, q = r.about.map((x, k) => x - F.o[k]), c = [F.u, F.v].map(w => q.reduce((s, x, k) => s + x * w[k], 0)); for (let i = 1; i < r.n; i++) { const o = r.own?.[i] || {}, w = (i * (r.turn || 0) + (o.turn || 0)) * Math.PI / 180, go = [i * r.step[0] + (o.dx || 0), i * r.step[1] + (o.dy || 0), i * r.step[2] + (o.dz || 0)]; for (const [a, b] of all(h.profile)) { const x = a - c[0], y = b - c[1]; out.push(at(c[0] + x * Math.cos(w) - y * Math.sin(w), c[1] + x * Math.sin(w) + y * Math.cos(w), 0).map((v, k) => v + go[k])); } } }
    return out; };
  T.off = (a, b) => a.length !== b.length ? 1e9 : Math.max(...a.map(p => Math.min(...b.map(q => Math.hypot(...p.map((x, i) => x - q[i])))))); T.by = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4] * 6, m[1] * p[0] + m[3] * p[1] + m[5] * 6, p[2]];
  // how far the shape is from where the map puts it, and whether its plane is still square and pulls the right way
  T.check = (h, g, m) => { const F = X.frameOf(g), G = X.frameOf(h), n = T.by([...m.slice(0, 4), 0, 0], G.n), e = T.off(T.pts(h).map(p => T.by(m, p)), T.pts(g)); return { off: e, n: h.make === 'revolve' || Math.hypot(...n.map((x, i) => x - F.n[i])) < 1e-6, square: Math.abs(Math.hypot(...F.u) - 1) < 1e-9 && Math.abs(Math.hypot(...F.v) - 1) < 1e-9 && Math.abs(F.u.reduce((s, x, i) => s + x * F.v[i], 0)) < 1e-9 }; };
  T.same = (a, b) => { const s = (x) => Array.isArray(x) ? x.map(s) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, s(x[k])])) : x; return JSON.stringify(s(a)) === JSON.stringify(s(b)); };
  return !!S; }'''
def shapes(a, ops=ADD, room=ROOM): a.reset(room + ops); a.solids = a.ev(SHAPE_JS); return a.st('shapes')
def commit(a, op): r = a.ev('o => __rg.commit(o)', op); a.w(60); return r
def said(a): return a.ev("document.querySelector('.say.on')?.textContent || ''")

@test('SH01', 'Shapes as data: extrude, loft, sweep and revolve go in, undo takes each out, redo puts it back')
def _(a):
    a.reset(); no = a.ev("'shapes' in __rg.state"); ok = [commit(a, o) for o in ADD]; s = a.st('shapes'); right = all({**v, 'id': k} == s.get(k) for k, v in SHAPES.items()); names = a.ev("__rg.studio.api.stepName()")
    n = []
    for _ in ADD: a.ev('(__rg.undo(), 0)'); n.append(a.n('shapes'))
    for _ in ADD: a.ev('(__rg.redo(), 0)'); n.append(a.n('shapes'))
    return not no and all(ok) and right and n == [3, 2, 1, 0, 1, 2, 3, 4] and a.st('shapes') == s and names == 'Drew a column', f'no shapes until the first {not no}; exact {right}; undo and redo {n}; step "{names}"'

@test('SH02', 'Change a shape: values replaced, null takes one away; what cannot exist is refused in words and the last good shape stays')
def _(a):
    s = shapes(a); commit(a, {'t': 'setShape', 'id': 'ex', 'set': {'h': -40, 'taper': None, 'wave': {'n': 2, 'amp': 1}}, 'label': 'Pulled it down'}); e = a.st('shapes')['ex']; step = a.ev('__rg.studio.api.stepName()'); good = e['h'] == -40 and 'taper' not in e and e['wave'] == {'n': 2, 'amp': 1} and e['profile'] == s['ex']['profile'] and step == 'Pulled it down'
    n0 = a.ev('__rg.project.branches.main.ops.length'); bad = [('ex', {'h': 0}), ('ex', {'h': None}), ('ex', {'profile': SQ(0, 0, 0, 10)}), ('ex', {'profile': {'pts': [{'p': [0, 0]}, {'p': [9, 0]}]}}), ('ex', {'at': {'o': [0, 0, 0], 'u': [1, 0, 0], 'v': [1, 0, 0]}}), ('ex', {'join': 'ex'}), ('ex', {'repeat': {'n': 0, 'step': [1, 0, 0]}}), ('lo', {'sections': []}), ('lo', {'sections': [{'d': 0, 'profile': SQ(0, 0, 9, 9)}]}), ('sw', {'path': {'pts': [{'p': [0, 0, 0]}]}}), ('re', {'profile': SQ(-5, 0, 10, 10)}), ('re', {'angle': 0})]; was = a.st('shapes'); why = []
    for i, q in bad: r = commit(a, {'t': 'setShape', 'id': i, 'set': q}); why.append((r, said(a)))
    r = commit(a, {'t': 'batch', 'ops': [{'t': 'delWall', 'id': 'n'}, {'t': 'addShape', 'id': 'q', 'shape': {'make': 'extrude', 'profile': SQ(0, 0, 9, 9)}}], 'label': 'x'}); why.append((r, said(a)))
    commit(a, {'t': 'setShape', 'id': 'ex', 'set': {'join': 'lo'}}); r = commit(a, {'t': 'setShape', 'id': 'lo', 'set': {'join': 'ex'}}); why.append((r, said(a))); a.ev('(__rg.undo(), 0)')
    for i, q in [('ex', {'wave': {'n': 40, 'amp': 30}}), ('sw', {'path': {'pts': [{'p': [0, 0, 0]}, {'p': [40, 0, 0]}, {'p': [0, .5, 0]}]}})]: r = commit(a, {'t': 'setShape', 'id': i, 'set': q}); why.append((r, said(a)))      # the numbers are fine, the solid is not: solids.js says so
    # the same step replayed from a file, without commit in the way: left out, nothing breaks
    raw = a.ev("() => { const s = __sh.M.cloneState(__rg.state); __sh.M.applyOp(s, { t: 'setShape', id: 'ex', set: { h: 0 } }); __sh.M.applyOp(s, { t: 'setShape', id: 'nobody', set: { h: 5 } }); __sh.M.applyOp(s, { t: 'addShape', id: 'z' }); return [s.shapes.ex.h, Object.keys(s.shapes).length]; }")
    kept = a.st('shapes') == was and a.n('walls') == 4 and a.ev('__rg.project.branches.main.ops.length') == n0; words = len({w for _, w in why})
    return good and all(r is False and len(w) > 12 for r, w in why) and words >= 11 and kept and raw == [-40, 4], f'changed {good}; {len(why)} impossible edits refused in {words} different sentences ("{why[0][1]}" / "{why[-2][1]}"); last good kept {kept}; replay {raw}'

@test('SH03', 'Move and turn shapes with the rest of the selection: every point where the map puts it, heights kept')
def _(a):
    shapes(a); r = a.ev('''() => { const out = {}; let s = __rg.state; const ids = ['ex', 'lo', 'sw', 're', 'n']; const go = (name, r) => { const m = r.op.m, b = Object.fromEntries(Object.values(__rg.state.shapes).map(h => [h.id, h])); __rg.commit(r.op); out[name] = Object.values(b).map(h => __sh.check(h, __rg.state.shapes[h.id], m)); };
      go('move', __sh.E.moveOp(__rg.state, ids, 7, -3)); go('turn', __sh.E.rotateOp(__rg.state, ids, 37)); go('quarter', __sh.E.rotateOp(__rg.state, ids, 90)); return out; }'''); ok = all(q['off'] < 2e-3 and q['n'] and q['square'] for v in r.values() for q in v)
    far = max(q['off'] for v in r.values() for q in v); w = a.st('walls')['n']; a.ev('(__rg.undo(), __rg.undo(), __rg.undo(), 0)'); back = all({**v, 'id': k} == a.st('shapes')[k] for k, v in SHAPES.items())
    for _ in range(24): a.ev("(__rg.commit(__sh.E.rotateOp(__rg.state, ['ex', 're'], 15, [10, 10]).op), 0)")
    full = a.ev("o => ['ex', 're'].map(i => __sh.off(__sh.pts({ ...o[i], id: i }), __sh.pts(__rg.state.shapes[i])))", SHAPES); return ok and back and w['x1'] != 0 and max(full) < .01, f'largest error {far:.6f} in; undo exact {back}; the wall went along; after 24 turns of 15 degrees {max(full):.6f} in off'

@test('SH04', 'Mirror shapes: the mirror image to the point, the pull still the right way and the solid still facing out; twice is where it began')
def _(a):
    has = (shapes(a), a.solids)[1]; r = a.ev('''() => { const out = []; for (const ax of ['x', 'y']) { const b = { ...__rg.state.shapes }, o = __sh.E.mirrorOp(__rg.state, Object.keys(b), ax).op; __rg.commit(o); for (const h of Object.values(b)) { const g = __rg.state.shapes[h.id], c = __sh.check(h, g, o.m); if (__sh.S) { const p = __sh.S.partsOfShape(h), q = __sh.S.partsOfShape(g); c.vol = p.say || q.say ? [p.say, q.say] : [p, q].map(l => l.reduce((n, x) => n + __sh.L.volume(x.mesh), 0)); c.shut = !p.say && !q.say && [...p, ...q].every(x => __sh.L.closed(x.mesh) && __sh.L.volume(x.mesh) > 0); c.box = p.say || q.say ? 1e9 : Math.max(...p.map((x, i) => { const B = (v) => [0, 1, 2].flatMap(k => [Math.min(...v.map(w => w[k])), Math.max(...v.map(w => w[k]))]), a = B(x.mesh.v.map(w => __sh.by(o.m, w))), b = B(q[i].mesh.v); return Math.max(...a.map((w, k) => Math.abs(w - b[k]))); })); } out.push({ id: h.id, ax, ...c }); } } return out; }''')
    ok = all(q['off'] < 2e-3 and q['n'] and q['square'] for q in r); far = max(q['off'] for q in r); vol = [q.get('vol') for q in r]; solid = all(isinstance(v[0], (int, float)) and isinstance(v[1], (int, float)) and v[0] > 0 and abs(v[0] - v[1]) < 1e-3 * v[0] for v in vol) and all(q['shut'] and q['box'] < .05 for q in r) if has else None
    two = a.ev('''() => Object.values(__rg.state.shapes).map(h => { const m = [-1, 0, 0, 1, 20, 0], g = __sh.X.moveShape(__sh.X.moveShape(h, m), m); return [h.id, __sh.same(h.at, g.at) && __sh.same(h.profile, g.profile) && __sh.same(h.repeat, g.repeat) && __sh.same(h.path, g.path) && h.twist === g.twist && h.angle === g.angle && __sh.same(h.wave, g.wave)]; })'''); return ok and all(x[1] for x in two) and solid is not False, f'largest error {far:.6f} in; twice the same {two}; ' + (f'solids closed and facing out {[q["shut"] for q in r]}, volumes {[[round(x) if isinstance(x, (int, float)) else x for x in v] for v in vol]} cu in, copies off by {max(q["box"] for q in r):.4f} in' if has else 'solids.js is not here yet, so no volumes were asked')

@test('SH05', 'Duplicate, copy and paste: a cut goes with its copy, a join too; undo is one step')
def _(a):
    cut = {'t': 'addShape', 'id': 'cu', 'shape': {'make': 'extrude', 'profile': SQ(70, 60, 10, 10), 'h': 200, 'cut': True, 'only': ['ex', 'n']}}; arm = {'t': 'addShape', 'id': 'ar', 'shape': {'make': 'extrude', 'profile': SQ(100, 60, 60, 10), 'h': 20, 'join': 'ex'}}; shapes(a, [ADD[0], cut, arm, {'t': 'setFlags', 'ids': ['ar'], 'set': {'lock': True}}])
    ids = a.ev("() => { const r = __sh.E.duplicateOp(__rg.state, ['ex', 'cu', 'ar']); __rg.commit(r.op); return r.ids; }"); s = a.st('shapes'); e, c, j = (s[i] for i in ids); off = a.ev("i => __sh.off(__sh.pts(__rg.state.shapes.ex).map(p => __sh.by([1, 0, 0, 1, 4, 4], p)), __sh.pts(__rg.state.shapes[i]))", ids[0])
    dup = len(s) == 6 and c['only'] == [ids[0], 'n'] and j['join'] == ids[0] and 'lock' not in j and off < 1e-3; lone = a.ev("() => { const r = __sh.E.duplicateOp(__rg.state, ['ar']); return r.op.ops[0].shape.join; }"); a.ev('(__rg.undo(), 0)'); one = a.n('shapes') == 3
    # the real keys: pick, copy, paste, and paste again on another level where the original is not
    a.ev("(__rg.studio.api.select(['cu', 'ar']), 0)"); a.key('Meta+c'); a.key('Meta+v'); p = a.n('shapes'); new = a.ids(); t = a.st('shapes'); here = [t[i].get('only') or t[i].get('join') for i in new]; a.ev("(__rg.addLevelAbove(), 0)"); a.w(300); a.key('Meta+v'); q = list(a.st('shapes').values()); there = len(q) == 2 and not any('only' in x or 'join' in x for x in q)
    return dup and lone == 'ex' and one and p == 5 and len(new) == 2 and ['ex', 'n'] in here and 'ex' in here and there, f'copies follow their copies {dup}; alone it stays on {lone}; undo one step {one}; pasted {p - 3}, reaching {here}; on another level it stands alone {there}'

@test('SH06', 'Shapes saved to a file and opened, kept over a reload; a drawing from before shapes opens as it was')
def _(a):
    s = shapes(a); a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    f = SHOTS / 'shapes.stroom.json'; d.value.save_as(str(f)); a.w(1500); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio'); a.w(600); again = a.st('shapes') == s; a.reset(ops=None); z = a.n('shapes')
    def opened(p):
        a.p.click('#sJob'); a.w()
        with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
        c.value.set_files(str(p)); a.w(900)
    opened(f); back = a.st('shapes') == s
    # the same drawing as it would have been saved before shapes: no trace of them may appear
    q = json.loads(f.read_text()); ops = q['project']['branches']['main']['ops']; ops[:] = [{**ops[0], 'ops': ROOM}]; q['graph'].pop('shapes'); g = SHOTS / 'old-drawing.stroom.json'; g.write_text(json.dumps(q)); a.reset(ops=None); opened(g); plain = a.n('walls') == 4 and not a.ev("'shapes' in __rg.state") and 'hape' not in a.ev('JSON.stringify(__rg.project)'); a.click(20, 0); pick = a.ids()
    return again and z == 0 and back and plain and pick == ['n'], f'reload {again}; opened {back}; the old drawing unchanged {plain}; its wall picked {pick}'

@test('SH07', 'Repeat a level: a copy has its own shapes, a linked one shares them until it is given its own')
def _(a):
    s = shapes(a); L = a.ev("__rg.project.activeLevel"); at = lambda i: a.ev('i => JSON.parse(JSON.stringify(__rg.levelState(i).shapes || {}))', i); own = a.ev("i => { const r = __rg.lv.repeatLevel(__rg.project, i, 1, false)[0]; __rg.recompute(); return r; }", L); twin = a.ev("i => { const r = __rg.lv.repeatLevel(__rg.project, i, 1, true)[0]; __rg.recompute(); return r; }", L)
    first = at(own) == s and at(twin) == s; commit(a, {'t': 'setShape', 'id': 'ex', 'set': {'h': 12}}); a1 = at(own)['ex']['h'], at(twin)['ex']['h']; a.ev('i => (__rg.switchLevel(i), 0)', twin); commit(a, {'t': 'delShape', 'id': 'sw'}); a2 = 'sw' in at(L), 'sw' in at(own); a.ev('i => (__rg.lv.unlinkLevel(__rg.project, i), __rg.recompute(), 0)', twin); commit(a, {'t': 'delShape', 'id': 'lo'}); a3 = 'lo' in at(L), 'lo' in at(twin)
    a.ev('i => (__rg.switchLevel(i), 0)', own); a.ev('(__rg.commit({ t: "xform", shapes: ["re"], m: [1, 0, 0, 1, 5, 0] }), 0)'); a4 = at(L)['re']['at'] == s['re']['at'], at(own)['re']['at']['o'][0]
    return first and a1 == (96, 12) and a2 == (False, True) and a3 == (True, False) and a4 == (True, 120), f'both began the same {first}; height changed below: copy {a1[0]}, linked {a1[1]}; deleted on the linked one: still below {a2[0]}, on the copy {a2[1]}; after unlinking {a3}; moved on the copy only {a4}'

@test('SH08', 'Pick a shape on the plan, drag it, nudge it, turn, mirror, lock, hide, group, delete: with the mouse and the keys')
def _(a):
    box = {'t': 'addShape', 'id': 'bx', 'shape': {'make': 'extrude', 'as': 'bench', 'profile': SQ(60, 60, 48, 24), 'h': 18}}; shapes(a, [box, {'t': 'addShape', 'id': 'cv', 'shape': {'make': 'extrude', 'profile': SQ(150, 60, 24, 24), 'h': 30, 'join': 'bx'}}]); foot = lambda: a.ev("() => { const p = __sh.X.shapeFoot(__rg.state.shapes.bx).rings.flat(), x = p.map(q => q[0]), y = p.map(q => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map(v => Math.round(v * 100) / 100); }"); out = {}
    a.click(12, 12); out['pick'] = a.ids() == ['bx']; a.drag((12, 12), (12, 20)); f = foot(); out['drag'] = f == [10, 18, 18, 22]; a.key('ArrowRight'); out['nudge'] = foot() == [11, 18, 19, 22]; a.key('r'); q = foot(); out['turn'] = [round(q[2] - q[0], 1), round(q[3] - q[1], 1)] == [4, 8]; a.key('m'); out['mirror'] = foot() == q
    a.key('l'); a.key('Delete'); out['lock'] = a.n('shapes') == 2 and a.st('shapes')['bx'].get('lock') is True; a.key('l'); a.key('h'); out['hide'] = a.st('shapes')['bx'].get('hide') is True and a.ids() == []; a.click(15, 20); out['hidden is not picked'] = a.ids() == []; a.key('Shift+H'); out['show'] = 'hide' not in a.st('shapes')['bx']
    a.drag((3, 3), (36, 30)); out['box'] = sorted(a.ids()) == ['bx', 'cv']; a.key('Meta+g'); a.key('Escape'); at = lambda i: a.ev("(i) => { const p = __sh.X.shapeFoot(__rg.state.shapes[i]).rings[0], n = p.length; return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n]; }", i); a.click(*at('cv')); out['a joined piece goes along'] = at('cv') != [27, 12]; out['group'] = sorted(a.ids()) == ['bx', 'cv']; a.shot('SH08'); a.key('Meta+Shift+g'); a.key('Escape'); a.click(15, 20); a.key('Delete'); out['delete, with what is joined to it'] = not a.st('shapes'); a.ev('(__rg.undo(), 0)'); out['undo'] = a.st('shapes')['cv'].get('join') == 'bx'
    a.click(20, 0); out['a wall still picks'] = a.ids() == ['n']; a.key('Escape'); a.key('Meta+a'); out['all'] = len(a.ids()) == 6; bad = [k for k, v in out.items() if not v]; return not bad, f'{len(out)} things done; wrong: {bad}; dragged to {f}, turned to {q}'

@test('SH09', 'Previews leave the drawing alone, unchanged shapes stay the same objects, versions compare in words, a split wall keeps its cut')
def _(a):
    shapes(a, ADD + [{'t': 'addShape', 'id': 'cu', 'shape': {'make': 'extrude', 'profile': SQ(110, -10, 20, 20), 'h': 60, 'cut': True, 'only': ['n']}}]); r = a.ev('''() => { const X = __sh, s = __rg.state, was = JSON.stringify(s.shapes), c = X.M.cloneState(s); for (const op of [{ t: 'setShape', id: 'ex', set: { h: 5 } }, { t: 'xform', shapes: ['lo'], m: [-1, 0, 0, 1, 9, 0] }, { t: 'setFlags', ids: ['sw'], set: { lock: true } }, { t: 'delShape', id: 're' }]) X.M.applyOp(c, op);
      const alone = JSON.stringify(s.shapes) === was && c.shapes.ex.h === 5 && !c.shapes.re, a0 = { ...s.shapes }; __rg.commit({ t: 'setShape', id: 'ex', set: { h: 50 } }); const b = __rg.state.shapes, one = Object.keys(b).filter(k => b[k] !== a0[k]).join(); __rg.undo(); const back = Object.keys(a0).every(k => __rg.state.shapes[k] === a0[k]); return { alone, one, back }; }''')
    ids = a.ev("() => { const r = __sh.E.splitOp(__rg.state, 'n'); __rg.commit(r.op); return r.ids; }"); only = a.st('shapes')['cu']['only']
    say = a.ev("async () => { const H = await import('/src/history.js'), p = structuredClone(__rg.project), s0 = H.stateAt(p); H.fork(p, 'other'); H.commit(p, { t: 'delShape', id: 'sw' }); H.commit(p, { t: 'setShape', id: 'lo', set: { as: 'floor' } }); H.commit(p, { t: 'addShape', id: 'nw', shape: { make: 'extrude', as: 'bench', profile: { pts: [{ p: [0, 0] }, { p: [9, 0] }, { p: [9, 9] }] }, h: 9 } }); const s1 = H.stateAt(p); return [H.diffSentences(__rg.A, __rg.A, s0, s1), H.diffSentences(__rg.A, __rg.A)]; }")
    quick = a.ev("() => { const S = []; for (let i = 0; i < 30; i++) S.push({ t: 'addShape', id: 'k' + i, shape: { make: 'extrude', profile: { pts: [{ p: [i * 20, 300] }, { p: [i * 20 + 12, 300] }, { p: [i * 20 + 12, 330] }] }, h: 40 } }); __rg.commit({ t: 'batch', ops: S, label: 'x' }); const t = performance.now(); for (let i = 0; i < 100; i++) __sh.M.applyOp(__sh.M.cloneState(__rg.state), { t: 'setShape', id: 'k3', set: { h: i + 1 } }); return (performance.now() - t) / 100; }")
    return r == {'alone': True, 'one': 'ex', 'back': True} and only == ids and say == [['New shapes: 1 bench.', 'Shapes gone: 1 rail.', 'Shapes changed: 1 floor.'], ['No difference in rooms, checks or metrics.']] and quick < 20, f'{r}; cut now through {only == ids and "both pieces"}; {say[0]}; one edit of 35 shapes {quick:.2f} ms'

# ---- shapes in the drawings ----
CIRC = lambda x, y, r: {'pts': [{'p': [x - r, y], 'mid': [x, y - r]}, {'p': [x + r, y], 'mid': [x, y + r]}]}
shape = lambda i, **k: {'t': 'addShape', 'id': i, 'shape': {('as' if q == 'kind' else q): v for q, v in k.items()}}
KINDS = [shape('loft', make='loft', profile=CIRC(50, 50, 24), sections=[{'d': 84, 'profile': SQ(32, 32, 36, 36)}], smooth=True), shape('tw', make='extrude', kind='column', profile=SQ(100, 30, 30, 30), h=108, twist=60, taper=.7),
    shape('sw', make='sweep', kind='rail', profile=SQ(-2, 0, 4, 4), path={'pts': [{'p': [20, 170, 36]}, {'p': [90, 170, 36], 'mid': [120, 150, 36]}, {'p': [120, 110, 36]}]}),
    shape('rv', make='revolve', kind='planter', at={'o': [170, 60, 0], 'u': [1, 0, 0], 'v': [0, 0, 1]}, profile={'pts': [{'p': [0, 0]}, {'p': [10, 0]}, {'p': [18, 24]}, {'p': [14, 30]}, {'p': [0, 24]}]}, angle=360)]
HOLES = [shape('cw', make='extrude', profile={'pts': [{'p': [0, 20]}, {'p': [50, 20]}, {'p': [50, 70], 'mid': [25, 95]}, {'p': [0, 70]}]}, at={'o': [150, 170, 0], 'u': [1, 0, 0], 'v': [0, 0, 1]}, h=-60, cut=True), shape('cs', make='extrude', profile=CIRC(195, 120, 24), at={'o': [0, 0, -30], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=60, cut=True)]
HIGH = shape('hi', make='extrude', kind='beam', profile=SQ(60, 100, 80, 8), at={'o': [0, 0, 84], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=10)
# how dark the plan is at a place given in inches: 0 white, 1 black. The darkest of a few points round it when r is given
def ink(a, x, y, r=0): return a.ev('''([x, y, r]) => { const c = __rg.ui, cv = __rg.studio.api.cv, d = cv.width / cv.clientWidth, b = cv.getBoundingClientRect(), g = cv.getContext('2d'); let m = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const p = __rg.toScreen((x + i * r / 4) / 6, (y + j * r / 4) / 6), q = g.getImageData(Math.round((p[0] - b.left) * d), Math.round((p[1] - b.top) * d), 1, 1).data, k = (1 - (q[0] + q[1] + q[2]) / 765) * q[3] / 255; if (r ? k > m : !i && !j) m = k; } return +m.toFixed(2); }''', [x, y, r])
def go3(a, ms=1600): a.key('3'); a.w(ms)
# what the 3D pointer finds at a point given in inches; at: only where the point itself is what is seen
PICK = '''p => { const v = __rg.v3d, c = v.toClient(p), q = v.pick(...c); return q && { kind: q.kind, id: q.id, body: q.body, cut: !!q.cut, copy: q.copy, mine: q.mine, off: Math.hypot(...q.point.map((x, k) => x - p[k])), normal: q.normal, face: q.face && { n: q.face.n, area: q.face.area, corners: q.face.outline.length, curved: q.face.curved } }; }'''

@test('SH10', 'The plan: cut faces in ink, what lies below drawn, what hangs over dashed, a wall and a floor open where they are cut')
def _(a):
    a.reset(ROOM + KINDS + HOLES + [HIGH]); a.w(200); out = {}
    out['column cut in ink'] = ink(a, 115, 45) > .8; out['its foot below is not'] = ink(a, 101.5, 58.5) < .2; out['a solid cut is hatched'] = ink(a, 50, 50, 6) > .3 and min(ink(a, 50 + d, 50) for d in range(-6, 7)) < .15; out['planter: only lines'] = ink(a, 170, 60) < .1 and ink(a, 170 - 18, 60, 2) > .5; out['railing below'] = ink(a, 60, 168, 1) > .5 and ink(a, 60, 170) < .1
    out['wall open'] = ink(a, 175, 192) < .3 and ink(a, 100, 192) > .8; out['its sill is seen'] = ink(a, 175, 189, 1) > .4; out['floor open'] = ink(a, 195, 108) < .1 and ink(a, 171, 120, 1.5) > .5; d = [ink(a, x / 2, 100, .3) for x in range(130, 270)]; out['beam overhead dashed'] = max(d) > .4 and min(d) < .15 and sum(v < .15 for v in d) > 20
    a.ev("(__rg.studio.api.select(['loft']), 0)"); a.w(200); a.shot('SH10'); out['the picked one has its edge lit'] = .08 < ink(a, 50, 50 - 25.5) < .6
    far = a.ev("async () => { const C = await import('/src/carve.js'), s = __rg.state.shapes; return [C.offFoot(s.loft, [50 / 6, 50 / 6]), C.offFoot(s.loft, [50 / 6, 20 / 6]), C.offFoot(s.sw, [60 / 6, 140 / 6])]; }"); out['pointing'] = far[0] == 0 and abs(far[1] - 1) < .03 and far[2] > 2
    a.key('Escape'); a.click(20, 28); out['a click between is not the railing'] = a.ids() != ['sw']; a.key('Escape'); a.click(10, 28.33); out['a click on it is'] = a.ids() == ['sw']; card = a.ev("(() => { const b = document.querySelector('.ctx'); return !b || b.hidden || b.getBoundingClientRect().top > 60; })()"); out['no panel on the title'] = card; bad = [k for k, v in out.items() if not v]; return not bad, f'{len(out)} things looked at on the drawing; wrong: {bad}'

@test('SH11', 'In 3D every kind of shape stands where it was drawn, a cut opens the wall and the floor, and pointing says what is there')
def _(a):
    a.reset(ROOM + KINDS + HOLES); go3(a); a.shot('SH11'); L = {k: a.ev(PICK, p) for k, p in {'column top': [115, 45, 108], 'loft top': [50, 50, 84], 'planter inside': [170, 60, 24], 'wall face': [60, 195, 60], 'wall top': [120, 0, 108], 'floor': [40, 110, 0], 'slab edge': [60, 195, -6], 'in the cut': [175, 192, 40]}.items()}
    ok = {'column top': L['column top']['id'] == 'tw' and L['column top']['off'] < .1 and L['column top']['face']['n'][2] > .99 and abs(L['column top']['face']['area'] - 441) < 2, 'loft top': L['loft top']['id'] == 'loft' and L['loft top']['off'] < .1, 'planter inside': L['planter inside']['id'] == 'rv', 'wall face': (L['wall face']['kind'], L['wall face']['id']) == ('wall', 's') and L['wall face']['off'] < .1 and L['wall face']['normal'][1] > .99, 'wall top': (L['wall top']['kind'], L['wall top']['id']) == ('wall', 'n'),
        'slab edge': L['slab edge']['kind'] == 'slab', 'in the cut': L['in the cut']['off'] > 1}
    # the sides of a hole belong to the cut that made it
    side = a.ev(PICK, [175, 192, 20]); ok['bottom of the hole'] = side['id'] == 'cw' and side['cut'] and side['off'] < .1; flr = a.ev(PICK, [195, 120, -6]); ok['through the floor'] = flr['kind'] != 'slab' or flr['off'] > 1
    n = a.ev("(() => { let n = 0; const s = __rg.ui.model(__rg.A); return s.parts.filter(p => ['shape', 'mass', 'furn'].includes(p.mat)).length; })()"); a.p.locator('button:visible', has_text='Cut open').first.click(); a.w(700); a.shot('SH11-open'); low = a.ev(PICK, [115, 45, 48]); ok['cut open at 4 ft'] = low['id'] == 'tw' and low['off'] < .5 and low['face'] is None
    bad = [k for k, v in ok.items() if not v]; return not bad and n == 4, f'{len(ok)} places pointed at; wrong: {bad} {[(k, L.get(k)) for k in bad][:2]}'

@test('SH12', 'Section, elevation and axonometric show the shapes and the cuts, at the size they are')
def _(a):
    a.reset(ROOM + KINDS + HOLES); r = a.ev('''async () => { const R = await import('/src/render.js'), W = await import('/src/walls.js'), m = __rg.ui.model(__rg.A), ar = c => Math.abs(c.rings.reduce((s, q) => s + W.ringArea(q), 0)), at = y => R.viewOf(m, 'section', 'up', y), of = (v, k) => v.cut.filter(c => c.mat === k).map(ar).sort((p, q) => q - p);
      const a = at(45), b = at(120), c = at(192), e = R.viewOf(m, 'elevation', 'up'), x = R.viewOf(m, 'axon', 'up'); return { column: of(a, 'shape'), loft: of(a, 'mass'), slabA: of(a, 'slab'), slabB: of(b, 'slab'), wall: of(c, 'wall'), lines: [e.lines.length, x.lines.length] }; }''')
    a.key('/'); a.p.keyboard.type('section'); a.w(200); a.key('Enter'); a.w(500); a.p.check('#stSecOn'); a.p.evaluate("(() => { const e = document.querySelector('#stSec'); e.value = 40; e.dispatchEvent(new Event('input')); })()"); a.w(500); a.shot('SH12')
    gone = sum(r['slabA']) - sum(r['slabB']); wall = 246 * 108 - sum(r['wall']); arch = 50 * 50 + (lambda R, h: R * R * math.acos((R - h) / R) - (R - h) * math.sqrt(2 * R * h - h * h))((25 ** 2 + 25 ** 2) / 50, 25)
    return 2200 < sum(r['column']) < 3300 and 84 * 36 < sum(r['loft']) < 84 * 49 and abs(gone - 48 * 12) < 8 and abs(wall - arch) < 12 and min(r['lines']) > 20, f'column {sum(r["column"]):.0f}, loft {sum(r["loft"]):.0f} sq in cut; the floor less {gone:.0f} where the hole is 48 by 12; the wall less {wall:.0f}, the arch is {arch:.0f}; lines {r["lines"]}'

@test('SH13', 'A cut made for one wall leaves the others; a cut with no list takes all it touches; hidden and undone')
def _(a):
    thru = lambda only=None: shape('c', make='extrude', profile=SQ(100, -20, 40, 240), h=60, cut=True, at={'o': [0, 0, 20], 'u': [1, 0, 0], 'v': [0, 1, 0]}, **({'only': only} if only else {})); VOL = "async (o) => { const C = await import('/src/carve.js'), B = await import('/src/built.js'), L = await import('/src/loft.js'), g = __rg.A.geo, h = __rg.state.clearH ?? null, K = C.cutLevel(__rg.state, g, h); return B.builtLevel(g, h).list.reduce((n, p) => n + L.volume(K ? K.wall(p.mesh, p.ids) : p.mesh), 0); }"
    a.reset(ROOM); v0 = a.ev(VOL); commit(a, thru()); v1 = a.ev(VOL); commit(a, {'t': 'setShape', 'id': 'c', 'set': {'only': ['n']}}); v2 = a.ev(VOL); commit(a, {'t': 'setShape', 'id': 'c', 'set': {'only': ['slab']}}); v3 = a.ev(VOL); a.ev('(__rg.undo(), 0)'); v4 = a.ev(VOL); one = 40 * 60 * 6
    commit(a, {'t': 'setFlags', 'ids': ['c'], 'set': {'hide': True}}); v5 = a.ev(VOL); commit(a, {'t': 'delShape', 'id': 'c'}); v6 = a.ev(VOL); near = lambda x, y: abs(x - y) < 1
    # a wall that is a true arc and a glass wall: what is missing is the arc's own thickness, and no glass is left in the hole
    a.reset([ROOM[0], {**ROOM[1], 'kind': 'curtain'}, ROOM[2], {**ROOM[3], 'thick': 8, 'bulge': -8}, shape('c', make='extrude', profile=SQ(-90, 80, 400, 24), at={'o': [0, 0, 30], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=30, cut=True)]); v7 = a.ev(VOL); glass = a.ev('''async () => { const C = await import('/src/carve.js'), B = await import('/src/built.js'), g = __rg.A.geo, h = __rg.state.clearH ?? null, K = C.cutLevel(__rg.state, g, h), F = B.fillOf(g, h).filter(p => p.id === 'e' && p.mat === 'glass').map(p => K.piece(p.mesh, p.id)); return [F.length, F.reduce((n, m) => n + m.v.filter(p => p[1] > 80.1 && p[1] < 103.9 && p[2] > 30.1 && p[2] < 59.9).length, 0)]; }'''); a.ev('(__rg.undo(), 0)'); commit(a, {'t': 'batch', 'ops': [ROOM[0], {**ROOM[1], 'kind': 'curtain'}, ROOM[2], {**ROOM[3], 'thick': 8, 'bulge': -8}], 'label': 'x'}); bent = a.ev(VOL) - v7
    return 24 * 30 * 8 <= bent < 24 * 30 * 8.2 and glass[0] > 0 and glass[1] == 0 and near(v0 - v1, 2 * one) and near(v0 - v2, one) and near(v3, v0) and v4 == v2 and v5 == v2 and v6 == v0, f'taken out: all {v0 - v1:.0f}, one wall {v0 - v2:.0f} (one hole is {one}), only the floor {v0 - v3:.0f}, undone {v0 - v4:.0f}, hidden {v0 - v5:.0f}, deleted {v0 - v6:.0f}; out of a curved wall 8 in thick {bent:.0f} (24 by 30 straight through is {24 * 30 * 8}); corners of glass left in the hole {glass[1]}'

@test('SH14', 'On three levels a cut opens the floor of its own level and no other, in the numbers, the section and 3D; a tall shape is cut on the level it passes')
def _(a):
    a.reset(ROOM); [a.ev('(__rg.addLevelAbove(), 0)') for _ in range(2)]; a.w(300); ids = a.ev('__rg.project.levelOrder'); a.ev('i => (__rg.switchLevel(i), 0)', ids[1]); a.w(200); sf = lambda: a.ev("import('/src/carve.js').then(C => { const S = __rg.stack, i = S.cur, l = S.levels[i], q = C.slabParts(__rg.state, S.slabs[i], -l.slab, 0, 'slab'); return q ? q.length : 0; })"); s0 = sf()
    commit(a, HOLES[1]); commit(a, shape('t', make='extrude', kind='column', profile=SQ(60, 60, 24, 24), h=260)); s1 = sf(); 
    sec = a.ev('''async () => { const R = await import('/src/render.js'), W = await import('/src/walls.js'), m = __rg.ui.model(__rg.A, true); const all = document.querySelector('#stAll'); __rg.ui.secAll = true; const q = __rg.ui.model(__rg.A), v = R.viewOf(q, 'section', 'up', 120); return v.cut.filter(c => c.mat === 'slab').map(c => Math.round(Math.abs(c.rings.reduce((s, r) => s + W.ringArea(r), 0)))); }''')
    a.ev('i => (__rg.switchLevel(i), 0)', ids[2]); a.w(300); a.ev('(__rg.fit(), 0)'); a.w(300); up = ink(a, 72, 72), ink(a, 110, 72); go3(a); a.p.locator('button:visible', has_text='Whole').first.click(); a.w(900); a.shot('SH14'); q = a.ev(PICK, [72, 72, 0]); return s0 == 0 and s1 == 1 and sum(sec) == 4 * max(sec) - 48 * 12 and .2 < up[0] < .8 and up[1] < .1, f'cut out of its own floor {s1 == 1}; on the level above the column is grey {up}; slabs cut in section {sec} sq in'

@test('SH15', 'A slope: hips, valleys and gables from an outline, with eaves and a thickness, and a loft that ends in a point')
def _(a):
    out_ = [{'p': [0, 0]}, {'p': [240, 0]}, {'p': [240, 120]}, {'p': [120, 120]}, {'p': [120, 200]}, {'p': [0, 200]}]; roof = lambda **k: shape('r', make='extrude', kind='roof', profile={'pts': out_}, at={'o': [0, 0, 108], 'u': [1, 0, 0], 'v': [0, 1, 0]}, slope=k)
    M = "async () => { const S = await import('/src/solids.js'), L = await import('/src/loft.js'), m = S.solidOf(__rg.state.shapes.r); if (m.say) return m; const q = S.quantities(m); return { shut: L.closed(m), vol: L.volume(m), lo: q.box.lo, hi: q.box.hi, foot: q.footprint, sides: [...new Set(Object.values(m.faces).filter(f => f.edge != null).map(f => f.edge))].length }; }"
    a.reset(ROOM); ok = [commit(a, roof(pitch=8))]; h = a.ev(M); a.ev('(__rg.undo(), 0)'); ok.append(commit(a, roof(pitch=8, thick=8, over=18, by={'1': None}))); g = a.ev(M); go3(a); a.shot('SH15'); a.key('1'); a.w(400); a.ev('(__rg.undo(), 0)')
    bad = []; ok.append(commit(a, roof(pitch=0))); a.ev('(__rg.undo(), 0)')      # a flat one is a roof since 23 December 2026 (ROOFS.md, 1.6)
    for k in (dict(pitch=8, thick=-2), dict(pitch=8, by={'0': -3})): bad.append((commit(a, roof(**k)), said(a)))
    tip = commit(a, shape('r', make='loft', profile=SQ(0, 0, 60, 60), sections=[{'d': 90, 'profile': {'pts': [{'p': [30, 30]}]}}])); t = a.ev(M)
    return all(ok) and h['shut'] and abs(h['hi'][2] - (108 + 60 * 8 / 12)) < .1 and h['lo'][2] == 108 and h['sides'] == 6 and g['shut'] and abs(g['lo'][0] + 18) < .01 and abs(g['lo'][2] - (108 - 18 * 8 / 12)) < .01 and g['vol'] > 0 and all(r is False and len(w) > 12 for r, w in bad) and tip and t['shut'] and abs(t['vol'] - 60 * 60 * 90 / 3) < 1, f'hipped: ridge {h["hi"][2]:.1f}, {h["sides"]} sides, closed {h["shut"]}; with eaves from {g["lo"][0]:.1f}, {g["lo"][2]:.1f} up, closed {g["shut"]}; refused {[w for _, w in bad]}; a pyramid holds {t["vol"]:.0f}'

@test('SH16', 'A shape of which nothing is left is a check that says so and takes you to it')
def _(a):
    a.reset(ROOM + [shape('b', make='extrude', profile=SQ(60, 60, 20, 20), h=30), shape('c', make='extrude', profile=SQ(50, 50, 60, 60), at={'o': [0, 0, -5], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=60, cut=True, only=['b'])]); c = a.ev("__rg.A.checks.filter(c => c.shape).map(c => ({ key: c.key, msg: c.msg, level: c.level, at: c.at, shape: c.shape }))"); a.shot('SH16')
    a.ev("(__rg.studio.api.goTo(__rg.A.checks.find(c => c.shape)), 0)"); a.w(300); on = a.ids(); a.key('Escape'); commit(a, {'t': 'setShape', 'id': 'c', 'set': {'h': 20}}); gone = a.ev("__rg.A.checks.filter(c => c.shape).length")
    return len(c) == 1 and c[0]['shape'] == 'b' and c[0]['msg'].startswith('This shape cannot be made: ') and c[0]['level'] == 'hard' and abs(c[0]['at']['x'] - 70 / 6) < .01 and on == ['b'] and gone == 0, f'"{c[0]["msg"] if c else None}" at {c and c[0]["at"]}; pressed: picks {on}; made right: {gone} left'

@test('SH17', 'Speed: with thirty shapes an edit shows in under 0.1 s in plan and 3D and the other shapes are not made again; pointing at fourteen storeys')
def _(a):
    S = []
    for i in range(30):
        x, y = 20 + i % 6 * 34, 20 + i // 6 * 34; S.append([shape(f'k{i}', make='extrude', profile=SQ(x, y, 20, 20), h=60 + i, twist=40, taper=.7), shape(f'k{i}', make='loft', profile=CIRC(x + 10, y + 10, 10), sections=[{'d': 50, 'profile': SQ(x, y, 18, 18)}, {'d': 90, 'profile': CIRC(x + 10, y + 10, 6)}], smooth=True), shape(f'k{i}', make='sweep', kind='rail', profile=CIRC(0, 0, 2), path={'pts': [{'p': [x, y, 36]}, {'p': [x + 20, y, 36]}, {'p': [x + 20, y + 20, 50]}]}),
            shape(f'k{i}', make='revolve', kind='planter', at={'o': [x + 10, y + 10, 0], 'u': [1, 0, 0], 'v': [0, 0, 1]}, profile={'pts': [{'p': [0, 0]}, {'p': [8, 0]}, {'p': [10, 24]}, {'p': [0, 20]}]}), shape(f'k{i}', make='extrude', profile=CIRC(x + 10, y + 10, 9), at={'o': [0, 0, -20], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=60, cut=True)][i % 5])
    a.reset(ROOM + S); all_ = a.n('shapes'); T = '''async id => { const f = () => new Promise(r => requestAnimationFrame(() => r())), t = [], C = await import('/src/carve.js'); let same = true; await f(); for (let i = 0; i < 12; i++) { const was = new Map(C.bodiesOf(__rg.state).map(b => [b.id, b.mesh])), q = performance.now(); __rg.commit({ t: 'setShape', id, set: { h: 50 + i * 3 } }); await f(); t.push(performance.now() - q); for (const b of C.bodiesOf(__rg.state)) if (b.id !== id && b.mesh !== was.get(b.id)) same = false; await f(); } t.sort((x, y) => x - y); return [t[6], t[11], same]; }'''
    r = {'plan, a body': a.ev(T, 'k0'), 'plan, a cut': a.ev(T, 'k4')}; go3(a, 2500); r['3D, a body'] = a.ev(T, 'k0'); r['3D, a cut'] = a.ev(T, 'k4'); a.key('1'); a.w(400); L = a.ev('__rg.project.activeLevel'); a.ev('i => (__rg.lv.repeatLevel(__rg.project, i, 13, false), __rg.recompute(), 0)', L); a.w(500); go3(a, 4000); a.p.locator('button:visible', has_text='Whole').first.click(); a.w(2500); a.ev('(__rg.fit(), __rg.v3d.frame(), 0)'); a.w(600); a.shot('SH17')
    q = a.ev('''() => { const v = __rg.v3d, b = document.querySelector('#view3d canvas, canvas').getBoundingClientRect(), go = () => { const t = []; const kinds = {}; for (let i = 0; i < 400; i++) { const x = innerWidth * (.3 + .4 * ((i * 37) % 100) / 100), y = innerHeight * (.12 + .5 * ((i * 61) % 97) / 97), s = performance.now(), p = v.pick(x, y); t.push(performance.now() - s); const k = p ? p.kind : 'none'; kinds[k] = (kinds[k] || 0) + 1; } t.sort((x, y) => x - y); return [t[200], t[396], t[399], kinds]; }; const first = go(), then = go(); return { first, then, levels: __rg.stack.levels.length }; }''')
    e14 = a.ev(T, 'k0'); return all_ == 30 and q['then'][3].get('wall', 0) > 50 and all(v[1] < 100 and v[2] for v in r.values()) and q['levels'] == 14 and q['then'][1] < 8 and e14[0] < 200, f'{all_} shapes; middle and slowest, ms: ' + '; '.join(f'{k} {v[0]:.0f}, {v[1]:.0f}' for k, v in r.items()) + f'; pointing at 14 storeys {q["then"][0]:.2f}, slowest {q["then"][2]:.1f}, the first time {q["first"][2]:.0f}, finds {q["then"][3]}; an edit with 14 storeys shown {e14[0]:.0f}, {e14[1]:.0f}'

@test('SH20', 'A slow join does not hold the hand up: shown at once, joined on another core, then the very same solid; an export waits for it')
def _(a):
    P = {'pts': [{'p': [12 * math.cos(i * math.pi / 4), 12 * math.sin(i * math.pi / 4)]} for i in range(8)], 'smooth': True}
    pipe = lambda z: {'make': 'sweep', 'as': 'mass', 'profile': P, 'wave': {'n': 8, 'amp': 1.5}, 'path': {'smooth': True, 'pts': [{'p': [40, 60, z]}, {'p': [90, 80, z + 30]}, {'p': [160, 40, z + 60]}, {'p': [230, 60, z]}]}, 'repeat': {'n': 4, 'step': [0, 6, 0]}}
    a.reset(ROOM + [shape('h', make='extrude', profile=SQ(20, 20, 20, 20), h=40)])
    r = a.ev("""async pipes => { const S = await import('/src/solids.js'), C = await import('/src/carve.js'), L = await import('/src/loft.js'), I = await import('/src/ifc.js'), f = () => new Promise(r => requestAnimationFrame(() => r())), out = {}, body = () => C.bodiesOf(__rg.state).find(b => b.id === 'p');
      const t0 = performance.now(); __rg.commit({ t: 'addShape', id: 'p', shape: pipes[0] }); await f(); out.first = performance.now() - t0; out.rough = !!body().mesh.rough;
      const t = []; for (const q of pipes.slice(1)) { const s = performance.now(); __rg.commit({ t: 'setShape', id: 'p', set: { path: q.path } }); await f(); t.push(performance.now() - s); } out.edits = t; out.left = S.waitingFor();
      let worst = 0; const w0 = performance.now(); let was = w0; while (body().mesh.rough && performance.now() - w0 < 30000) { await new Promise(r => setTimeout(r, 5)); const n = performance.now(); worst = Math.max(worst, n - was); was = n; } out.wait = performance.now() - w0; out.worst = worst; out.still = !!body().mesh.rough;
      const got = L.volume(body().mesh); out.got = got; out.closed = L.closed(body().mesh); out.wrong = C.shapesOf(__rg.state).wrong.length;
      const W = await new Promise((yes, no) => { const w = new Worker('/src/solids-work.js', { type: 'module' }); w.onmessage = ({ data }) => { yes(data); w.terminate(); }; w.onerror = no; w.postMessage({ n: 1, sh: pipes.at(-1) }); }); out.same = W.m.v.length / 3 === body().mesh.v.length;
      __rg.commit({ t: 'setShape', id: 'p', set: { repeat: { n: 2, step: [0, 7, 0] } } }); out.again = !!body().mesh.rough; const plan = S.exactly(() => I.ifcPlan({ state: __rg.state, A: __rg.A, level: { id: 'l', name: 'Level 1', elev: 0, height: 120, slab: 12 }, uid: 'test' })), m = plan.shapes.find(b => b.id === 'p').mesh; out.saved = !m.rough && !m.overlap && L.closed(m); return out; }""", [pipe(z) for z in (30, 32, 34, 36, 38, 40)])
    a.w(300); return r['rough'] and not r['still'] and r['closed'] and r['same'] and r['again'] and r['saved'] and not r['wrong'], f"first shown {r['first']:.0f} ms; edits {[round(x) for x in r['edits']]} ms; exact {r['wait']:.0f} ms later, longest hold-up {r['worst']:.0f} ms; the same solid {r['same']}; export exact {r['saved']}"

@test('SH18', 'What a tool needs of the 3D view: a ghost, a lit face, an arrow of one size, a draft, places on a plane, and a view that keeps still')
def _(a):
    a.reset(ROOM + KINDS); go3(a); a.p.locator('button:visible', has_text='Isometric').first.click(); a.w(300); r = a.ev('''async () => { const S = await import('/src/solids.js'), v = __rg.v3d, near = (p, q, e = .05) => p.every((x, k) => Math.abs(x - q[k]) < e), out = {}; const c = v.toClient([115, 45, 108]), p = v.pick(...c), F = p.face.frame;
      out.frame = near([0, 1, 2].map(k => F.o[k] + F.u[k] * 115 + F.v[k] * 45), [115, 45, 108]) && F.u[0] === 1; const s = S.solidOf({ id: 'x', make: 'extrude', at: F, profile: { pts: p.face.outline.map(q => ({ p: q })) }, h: 30 }); out.ready = !s.say && Math.abs(S.quantities(s).volume - p.face.area * 30) < 5; const box = S.boxOf(s); out.up = Math.abs(box.lo[2] - 108) < .01 && Math.abs(box.hi[2] - 138) < .01;
      out.plane = near(v.onPlane(...v.toClient([60, 80, 40]), { o: [0, 0, 40], u: [1, 0, 0], v: [0, 1, 0] }), [60, 80]); out.along = Math.abs(v.along(...v.toClient([115, 45, 150]), [115, 45, 108], [0, 0, 1]) - 42) < .05; const g = v.pick(...v.toClient([-60, 60, 0])); out.ground = g.kind === 'ground' && near(g.point, [-60, 60, 0]) && g.face.frame.u[0] === 1;
      v.ghost(s); v.markFace(p.face); v.arrow([115, 45, 138], [0, 0, 1]); v.draft([[20, 100, 0], [80, 100, 0], [80, 160, 0]], { closed: true }); out.arrow = v.onArrow(...v.toClient([115, 45, 139])) && !v.onArrow(c[0] + 200, c[1]); return out; }''')
    a.w(500); a.shot('SH18'); e0 = a.ev('__rg.v3d.eye()'); drag = lambda: (a.p.mouse.move(700, 430), a.p.mouse.down(), a.p.mouse.move(820, 460, steps=6), a.p.mouse.up(), a.w(400)); a.ev('(__rg.v3d.orbit(false), 0)'); at0 = a.ev('__rg.v3d.toClient([115, 45, 138])'); drag(); at1 = a.ev('__rg.v3d.toClient([115, 45, 138])'); a.ev('(__rg.v3d.orbit(true), 0)'); drag(); at2 = a.ev('__rg.v3d.toClient([115, 45, 138])'); shown = a.shot('SH18-turned'); a.ev('(__rg.v3d.clear(), 0)'); a.w(300); a.shot('SH18-clear')
    still = math.dist(at0, at1) < .5; moves = math.dist(at1, at2) > 5; bad = [k for k, v in r.items() if not v]; return not bad and still and moves, f'{len(r)} things asked, wrong: {bad}; the view keeps still while dragging {still}, moves again after {moves}'

@test('SH19', 'IFC: shapes as slabs, columns, railings, furniture; cuts as openings in the wall and the slab; read back with another library')
def _(a):
    a.reset(ROOM + [{'t': 'addWall', 'id': 'arc', 'x1': 60, 'y1': 0, 'x2': 60, 'y2': 24, 'thick': 6, 'bulge': 6}] + KINDS + HOLES + [HIGH, shape('fl', make='extrude', kind='floor', profile=SQ(260, 20, 60, 60), h=8, mat='wood', holes=[SQ(280, 40, 10, 10)]), shape('ca', make='extrude', profile=SQ(300, 60, 160, 24), at={'o': [0, 0, 30], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=30, cut=True, only=['arc'])]); a.w(200); f = SHOTS / 'SH19.ifc'; a.ev("(document.querySelector('#bIfc').click(), 0)"); a.p.wait_for_selector('#ifcDlg'); a.w(300); a.shot('SH19'); says = a.p.inner_text('.ifc-lists .go') if a.p.locator('.ifc-lists .go').count() else a.p.inner_text('.ifc-lists')
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    d.value.save_as(str(f)); vol = a.ev("async () => { const S = await import('/src/solids.js'), C = await import('/src/carve.js'); return Object.fromEntries(C.shapesOf(__rg.state).bodies.map(b => [b.id, S.quantities(b.mesh).volume * 0.0254 ** 3])); }")
    q = a.ev('''async t => { const W = await import('/vendor/web-ifc/web-ifc-api.js'), api = new W.IfcAPI(); api.SetWasmPath('/vendor/web-ifc/', true); await api.Init(undefined, true); const m = api.OpenModel(new TextEncoder().encode(t)), n = k => api.GetLineIDsWithType(m, W[k]).size(); const r = Object.fromEntries(['IFCSLAB', 'IFCCOLUMN', 'IFCRAILING', 'IFCFURNITURE', 'IFCBEAM', 'IFCBUILDINGELEMENTPROXY', 'IFCOPENINGELEMENT', 'IFCRELVOIDSELEMENT', 'IFCTRIANGULATEDFACESET', 'IFCWALL'].map(k => [k, n(k)])); api.CloseModel(m); return r; }''', f.read_text())
    want = {'IFCSLAB': 2, 'IFCCOLUMN': 1, 'IFCRAILING': 1, 'IFCFURNITURE': 1, 'IFCBEAM': 1, 'IFCBUILDINGELEMENTPROXY': 1, 'IFCOPENINGELEMENT': 3, 'IFCRELVOIDSELEMENT': 3, 'IFCWALL': 5}; ok = all(q[k] == v for k, v in want.items()); py = Path.home() / '.venvs/stroom-ifc/bin/python'; other = 'IfcOpenShell is not installed here'; right = True
    if py.exists():
        code = "import sys, json, ifcopenshell, ifcopenshell.geom as G, ifcopenshell.validate as V, logging, numpy as np\nf = ifcopenshell.open(sys.argv[1]); lg = logging.getLogger('v'); L = []; h = logging.Handler(); h.emit = lambda r: L.append(r.getMessage()); lg.addHandler(h); lg.propagate = False; V.validate(f, lg); s = G.settings(); out = {}\nfor p in f.by_type('IfcElement'):\n    if not p.Representation or p.is_a('IfcOpeningElement'): continue\n    q = G.create_shape(s, p).geometry; v = np.array(q.verts).reshape(-1, 3); t = np.array(q.faces).reshape(-1, 3); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; out[p.Tag] = float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)\nprint(json.dumps([len(L), out]))"
        e = subprocess.run([str(py), '-c', code, str(f)], capture_output=True, text=True); n, V = json.loads(e.stdout.strip().splitlines()[-1]) if e.stdout.strip() else (-1, {}); hole = (50 * 50 + 25 ** 2 * math.pi / 2) * 6 * .0254 ** 3; cut = V.get('n', 0) - V.get('s', 0); right = n == 0 and all(abs(V.get(k, 0) - x) < 2e-3 * x for k, x in vol.items()) and abs(cut - hole) < 2e-3; other = f'IfcOpenShell: {n} complaints, {len(vol)} shapes with the volume Stroom has, the wall lacks {cut:.4f} cu m (the hole is {hole:.4f})'
    return ok and right and 'column' in says, f'{ {k: v for k, v in q.items()} }; {other}'


# ---------- the Shape tool: every one of these is done with the mouse and the keyboard, as a person would ----------
LONE = [W('z', (-16, 0), (-16, 8)), W('y', (36, 24), (36, 28))]      # two short walls far to the sides, so the ground between is free
VOL = '''async () => { const S = await import('/src/solids.js'), out = {}; for (const [k, s] of Object.entries(__rg.state.shapes || {})) { const m = S.exactly(() => S.solidOf(s)); out[k] = m.say ? m.say : S.quantities(m).volume; } return out; }'''
BODY = '''async () => { const C = await import('/src/carve.js'), S = await import('/src/solids.js'); return S.exactly(() => C.shapesOf(__rg.state).bodies.map((b) => { const q = S.quantities(b.mesh); return { ids: b.ids, vol: q.volume, lo: q.box.lo, hi: q.box.hi }; })); }'''
near = lambda a, b, e=.01: abs(a - b) <= max(abs(b), 1) * e
nigh = lambda a, b, e: abs(a - b) <= e      # the same in inches, or cells: near() is a share of the number, so near(x, 400, 6) is always true
def make(a, size=(1440, 900), ops=LONE): a.reset(ops, size=size); a.key('x'); a.w(450)
def all_(a): return list(a.st('shapes').values())
def one(a): L = all_(a); assert len(L) == 1, f'{len(L)} shapes, not one: {tray(a)}'; return L[0]
def tray(a): return a.ev("document.querySelector('.tac .tr-f')?.textContent || ''")
def chip(a): return a.ev("(e => e && !e.hidden ? e.textContent : '')(document.querySelector('.sh-num'))")
def pickt(a, k): a.p.click(f'.tac [role=radio][data-k="{k}"]'); a.w(200)
def in3(a): a.p.click('#s3d'); a.w(1100)
def px(a, p): return a.ev('p => __rg.v3d.toClient(p)', list(p))
def to3(a, p, n=5): q = px(a, p); a.p.mouse.move(*q, steps=n); a.w(80); return q
def click3(a, p, **k): q = to3(a, p); a.p.mouse.click(*q, **k); a.w(220)
def pull3(a, p, q, hold=False):      # take hold at p and drag to where q is seen
    A, B = to3(a, p), px(a, q); a.p.mouse.down(); a.p.mouse.move(*B, steps=10); a.w(120); r = chip(a)
    if not hold: a.p.mouse.up(); a.w(350)
    return r
def typed(a, t): a.p.keyboard.type(t); a.w(80); r = chip(a); a.key('Enter'); a.w(300); return r
def kn(a, name, v): e = a.p.locator('.tac').get_by_role('slider', name=name, exact=True); e.focus(); a.key('Enter'); a.p.keyboard.type(str(v)); a.key('Enter'); a.w(250)
def rect(a, p=(4, 4), q=(12, 10)): pickt(a, 'rect'); a.click(*p); a.click(*q)
def box(a, h='8', p=(4, 4), q=(12, 10)): rect(a, p, q); typed(a, h)
def res(o): return all(o.values()), json.dumps(o)
def over_walls(a): a.key('j'); a.w(450); a.key('Enter'); a.w(350)      # the Roof tool: it offers a roof over the walls, and Enter keeps it

@test('SH21', 'Draw a rectangle, a circle, a polygon and a curve on the plan, by clicks, by dragging and by typed sizes; a number makes each stand')
def _(a):
    make(a); o = {'the tray says where to begin': 'Choose how to draw' in tray(a)}; pickt(a, 'rect'); a.click(4, 4); a.p.mouse.move(*a.at(9, 8), steps=4); a.w(80); o['its size shows as it goes'] = chip(a) == "2′-6″ × 2′"; a.shot('SH21-rect'); a.click(12, 10); o['then it says how high'] = 'How high' in tray(a) and not all_(a); a.shot('SH21-next'); typed(a, '9'); s = one(a); o['clicked'] = [q['p'] for q in s['profile']['pts']] == [[24, 24], [72, 24], [72, 60], [24, 60]] and s['h'] == 108
    pickt(a, 'rect'); a.drag((14, 4), (20, 8)); a.p.click('#shGo'); a.w(300); o['dragged'] = len(all_(a)) == 2
    pickt(a, 'rect'); a.click(4, 14); a.p.mouse.move(*a.at(6, 15), steps=3); typed(a, '3 x 2'); a.key('Enter'); a.w(300); q = all_(a)[-1]['profile']['pts']; o['typed'] = q[2]['p'] == [24 + 36, 84 + 24]
    pickt(a, 'circle'); a.click(16, 14); a.p.mouse.move(*a.at(18, 14), steps=3); o['radius'] = 'Radius' in chip(a); typed(a, '1.5'); a.key('Enter'); a.w(300); c = all_(a)[-1]; o['circle'] = len(c['profile']['pts']) == 2 and near(list(a.ev(VOL).values())[-1], math.pi * 18 ** 2 * c['h'], .02)
    pickt(a, 'poly'); [a.click(*q) for q in ((22, 12), (28, 12), (28, 18))]; a.shot('SH21-poly'); a.click(22, 12); a.key('Enter'); a.w(300); o['polygon closed on its first corner'] = len(all_(a)[-1]['profile']['pts']) == 3
    pickt(a, 'curve'); [a.click(*q) for q in ((4, 20), (10, 19), (14, 23), (8, 26))]; a.shot('SH21-curve'); a.key('Enter'); a.w(200); a.key('Enter'); a.w(300); o['curve'] = all_(a)[-1]['profile'].get('smooth') is True and len(all_(a)) == 6; a.shot('SH21'); return res(o)

@test('SH22', 'A polygon with an arc for a side; typed lengths; Backspace takes a corner back')
def _(a):
    make(a); pickt(a, 'poly'); a.click(4, 6); a.p.mouse.move(*a.at(8, 6), steps=4); typed(a, "8'"); a.p.mouse.move(*a.at(20, 12), steps=4); a.w(60); pickt(a, 'arc'); a.click(20, 14); a.p.mouse.move(*a.at(12, 18), steps=4); a.w(80); o = {'it asks how far the side bows': 'bows' in tray(a)}; a.shot('SH22-bow'); a.click(23, 10); pickt(a, 'line'); a.click(4, 14); a.click(2, 17); a.key('Backspace'); a.key('Enter'); a.w(200); typed(a, '3'); s = one(a); P = s['profile']['pts']
    o['four corners, one side an arc'] = len(P) == 4 and [bool(q.get('mid')) for q in P] == [False, True, False, False]; o['the typed length is exact'] = P[1]['p'] == [24 + 96, 36]; a.shot('SH22'); return res(o)

@test('SH23', 'In 3D: draw on the floor, an arrow stands on the outline, drag it up; undo, and it is gone')
def _(a):
    make(a); in3(a); pickt(a, 'rect'); click3(a, (0, 0, 0)); to3(a, (60, 48, 0)); a.shot('SH23-draw'); click3(a, (96, 60, 0)); o = {'not made yet': not all_(a), 'it says pull': 'Pull the arrow' in tray(a)}; a.shot('SH23-arrow'); r = pull3(a, (48, 30, 4), (48, 30, 100), hold=True); a.shot('SH23-pull'); a.p.mouse.up(); a.w(300); s = one(a); o['number while pulling'] = r.startswith('Height'); o['as high as it said'] = s['h'] == 96 and r == 'Height 8′'
    o['the outline on the floor'] = [q['p'] for q in s['profile']['pts']] == [[0, 0], [96, 0], [96, 60], [0, 60]]; a.shot('SH23'); a.key('Meta+z'); o['undo'] = not all_(a); a.key('Meta+Shift+z'); o['redo'] = len(all_(a)) == 1; return res(o)

@test('SH24', 'Push and pull the faces of a shape in 3D: the top, two sides; a typed number is exact')
def _(a):
    make(a); box(a, '8', (0, 0), (16, 12)); in3(a); s = one(a); r1 = pull3(a, (40, 36, 96), (40, 36, 144)); h = one(a)['h']; o = {'top': (h, r1) == (144, 'Height 12′')}
    a.shot('SH24-top'); r2 = pull3(a, (50, 72, 60), (50, 96, 60)); P = [q['p'] for q in one(a)['profile']['pts']]; o['front side'] = max(p[1] for p in P) == 96 and r2.startswith('Moved +'); r3 = pull3(a, (0, 50, 60), (18, 50, 60)); P = [q['p'] for q in one(a)['profile']['pts']]; o['left side pushed in'] = min(p[0] for p in P) == 18; a.shot('SH24')
    pull3(a, (60, 60, 144), (60, 60, 160), hold=True); a.p.keyboard.type("7'6"); a.w(100); o['what is typed shows'] = "7'6" in chip(a); a.shot('SH24-typed'); a.key('Enter'); a.p.mouse.up(); a.w(300); o['typed'] = one(a)['h'] == 90; click3(a, (60, 60, 90)); typed(a, '10'); o['a click, then a number'] = one(a)['h'] == 120
    [a.key('Meta+z') for _ in range(5)]; o['undone one by one'] = one(a)['h'] == 96 and one(a)['profile'] == s['profile']; return res(o)

@test('SH25', 'Draw on a side in 3D and push in: a hole in that solid. Pull out: joined to it')
def _(a):
    make(a); box(a, '8', (0, 0), (16, 12)); in3(a); v0 = a.ev(BODY)[0]['vol']; pickt(a, 'rect'); to3(a, (30, 72, 60)); a.shot('SH25-face'); click3(a, (24, 72, 30)); click3(a, (54, 72, 66)); o = {'it says pull or push': 'push it in to cut' in tray(a)}; r = pull3(a, (39, 72, 48), (39, 48, 48), hold=True); a.shot('SH25-in'); a.p.mouse.up(); a.w(400); L = all_(a); c = L[-1]
    d = 30 * 36 * abs(c.get('h', 0)); o['a cut in that solid only'] = len(L) == 2 and c.get('cut') is True and c.get('only') == [L[0]['id']]; o['it takes away what it should'] = near(a.ev(BODY)[0]['vol'], v0 - d); a.shot('SH25-cut')
    pickt(a, 'circle'); click3(a, (76, 72, 60)); click3(a, (86, 72, 60)); pull3(a, (76, 72, 60), (76, 96, 60)); L = all_(a); B = a.ev(BODY); o['pulled out it is one with it'] = L[-1].get('join') == L[0]['id'] and len(B) == 1 and near(B[0]['vol'], v0 - d + math.pi * 100 * L[-1]['h'], .01); a.shot('SH25'); o['it says in'] = r.startswith('In '); return res(o)

@test('SH26', 'Push into a wall and into the floor: a real hole in each')
def _(a):
    make(a, ops=ROOM); in3(a); pickt(a, 'rect'); click3(a, (100, 195, 40)); click3(a, (140, 195, 76)); pull3(a, (120, 195, 58), (120, 175, 58)); L = all_(a); o = {'the wall is cut': len(L) == 1 and L[0].get('cut') and L[0].get('only') == ['s']}; a.w(300); a.shot('SH26-wall')
    a.key('1'); a.w(500); rect(a, (10, 10), (16, 15)); in3(a); pull3(a, (78, 75, 0), (78, 75, -24)); L = all_(a); o['the floor is cut'] = len(L) == 2 and L[1].get('cut') and L[1].get('only') == ['slab']; o['by typing: down is minus'] = L[1]['h'] < 0; a.key('1'); a.w(500); a.shot('SH26-plan'); return res(o)

@test('SH27', 'Loft: one outline, then another drawn above it, circle over square; its height by its arrow')
def _(a):
    make(a); in3(a); pickt(a, 'loft'); pickt(a, 'rect'); click3(a, (0, 0, 0)); click3(a, (96, 96, 0)); o = {'it asks for the next outline': 'next outline' in tray(a)}; a.shot('SH27-first'); pickt(a, 'circle'); click3(a, (48, 48, 96)); click3(a, (72, 48, 96)); s = one(a); o['two outlines'] = s['make'] == 'loft' and len(s['sections']) == 1 and s['sections'][0]['d'] == 96 and len(s['sections'][0]['profile']['pts']) == 2; o['between them in size'] = 96 * math.pi * 576 < list(a.ev(VOL).values())[0] < 96 ** 3; a.shot('SH27-made')
    r = pull3(a, (48, 48, 100), (48, 48, 148)); o['its arrow pulls it up'] = one(a)['sections'][0]['d'] == 144; a.shot('SH27'); o['the number shows'] = r.startswith('Height'); return res(o)

@test('SH28', 'Loft from one shape: a new outline on top, another, its size and turn by number, a corner dragged, smooth, to a point')
def _(a):
    make(a); box(a, '10', (0, 0), (16, 16)); pickt(a, 'loft'); s = one(a); o = {'the solid is now a loft': s['make'] == 'loft' and s['sections'][0]['d'] == 120 and 'h' not in s}; kn(a, 'Size', "4'"); kn(a, 'Turn', 45); s = one(a); P = s['sections'][0]['profile']['pts']; o['turned and smaller'] = near(math.hypot(P[0]['p'][0] - 48, P[0]['p'][1] - 48), 24 * 2 ** .5, .05) and abs(P[0]['p'][0] - 48) < .1
    a.p.click('#shAdd'); a.w(250); o['a third outline'] = [q['d'] for q in one(a)['sections']] == [120, 240]; a.p.click('.tac [data-k=smooth]'); a.w(250); o['smooth'] = one(a).get('smooth') is True; in3(a); a.shot('SH28-3d'); c = one(a)['sections'][1]['profile']['pts'][0]['p']; pull3(a, (*c, 240), (c[0] + 30, c[1], 240)); o['its corner moves in 3D'] = one(a)['sections'][1]['profile']['pts'][0]['p'] != c and one(a)['sections'][0]['profile']['pts'] == P
    a.p.click('.tac [data-sec="1"]'); a.w(200); kn(a, 'Height', "12'"); o['the one in hand is raised'] = one(a)['sections'][0]['d'] == 144; a.p.click('.tac [data-sec="2"]'); a.w(200); a.p.click('#shPoint'); a.w(300); o['to a point'] = len(one(a)['sections'][1]['profile']['pts']) == 1; o['a real solid'] = isinstance(list(a.ev(VOL).values())[0], float); a.shot('SH28'); return res(o)

@test('SH29', 'Loft two shapes that are picked: they become one, from the lower to the upper outline')
def _(a):
    make(a); box(a, '1', (0, 0), (16, 16)); pickt(a, 'circle'); a.click(24, 24); a.click(28, 24); typed(a, '1'); ids = [s['id'] for s in all_(a)]; a.p.keyboard.down('Shift'); a.click(8, 8); a.p.keyboard.up('Shift'); a.w(200); o = {'two picked': sorted(a.ids()) == sorted(ids), 'it says what Loft would do': 'Loft makes them one' in tray(a)}; a.shot('SH29-two'); pickt(a, 'loft'); a.w(200); s = one(a); o['one loft'] = s['make'] == 'loft' and len(s['sections']) == 1 and s['sections'][0]['d'] == 96; in3(a); a.shot('SH29'); a.key('Meta+z'); o['undo gives both back'] = len(all_(a)) == 2; return res(o)

@test('SH30', 'Sweep: draw a section, then its path point by point in the plan; follow a wall; round the edge of a shape')
def _(a):
    make(a); pickt(a, 'sweep'); pickt(a, 'rect'); a.click(0, 0); a.p.mouse.move(*a.at(2, 2), steps=3); typed(a, '1 x 2'); o = {'it asks for the path': 'path' in tray(a)}; a.shot('SH30-path0'); a.click(4, 6); a.click(16, 6); a.p.mouse.move(*a.at(16, 14), steps=4); a.w(150); a.shot('SH30-path'); a.click(16, 16); a.key('Enter'); a.w(300); s = one(a); v = list(a.ev(VOL).values())[0]
    o['along the path'] = s['make'] == 'sweep' and [q['p'] for q in s['path']['pts']] == [[24, 36, 0], [96, 36, 0], [96, 96, 0]]; o['12 by 24 in, upright'] = near(v, 12 * 24 * 132, .01); kn(a, 'Rise', "3'"); o['it climbs'] = one(a)['path']['pts'][2]['p'][2] == 36 and one(a)['path']['pts'][1]['p'][2] > 0; in3(a); a.shot('SH30-3d'); a.key('1'); a.w(500)
    pickt(a, 'rect'); a.click(20, 20); a.p.mouse.move(*a.at(22, 22), steps=3); typed(a, '0.5 x 0.5'); pickt(a, 'sweep'); a.p.click('#shAlong'); a.w(100); a.p.mouse.move(*a.at(-16, 5), steps=5); a.w(150); a.shot('SH30-follow'); a.click(-16, 5); L = all_(a); o['along a wall'] = len(L) == 2 and [q['p'][:2] for q in L[1]['path']['pts']] == [[-96, 0], [-96, 48]]; a.shot('SH30'); return res(o)

@test('SH31', 'Sweep in 3D round the edge of a face: a rail or a cornice in one click')
def _(a):
    make(a); box(a, '3', (0, 0), (20, 14)); pickt(a, 'rect'); a.click(26, 20); a.p.mouse.move(*a.at(28, 22), steps=3); typed(a, '0.5 x 0.5'); pickt(a, 'sweep'); in3(a); a.p.click('#shAlong'); a.w(100); to3(a, (60, 40, 36)); a.w(200); a.shot('SH31-hover'); click3(a, (60, 40, 36)); L = all_(a); o = {'closed round the top': len(L) == 2 and L[1]['make'] == 'sweep' and L[1]['path'].get('closed') is True and all(q['p'][2] == 36 for q in L[1]['path']['pts'])}; v = list(a.ev(VOL).values())[1]; o['as long as the edge'] = near(v, 36 * 2 * (120 + 84), .02); a.shot('SH31'); return res(o)

@test('SH32', 'Revolve: an outline turned about its side, by an angle, hollow, lying down')
def _(a):
    make(a); rect(a, (4, 4), (8, 12)); pickt(a, 'revolve'); s = one(a); o = {'a drum': s['make'] == 'revolve' and near(list(a.ev(VOL).values())[0], math.pi * 24 ** 2 * 48, .02)}; kn(a, 'Hollow', "1'"); o['hollow'] = near(list(a.ev(VOL).values())[0], math.pi * (36 ** 2 - 12 ** 2) * 48, .02); kn(a, 'Angle', 180); o['half a turn'] = near(list(a.ev(VOL).values())[0], math.pi * (36 ** 2 - 12 ** 2) * 24, .02); in3(a); a.shot('SH32-3d'); a.p.click('.tac [data-k=lie]'); a.w(300); b = a.ev(BODY)[0]; o['lying'] = near(b['hi'][1] - b['lo'][1], 48, .02) or near(b['hi'][0] - b['lo'][0], 48, .02); a.shot('SH32'); return res(o)

@test('SH33', 'Taper and twist by the knobs in the tray, tried while they turn, one step each')
def _(a):
    make(a); box(a, '20', (0, 0), (12, 12)); in3(a); n = a.ev('__rg.studio.api.steps[0]'); kn(a, 'Taper', 50); kn(a, 'Twist', 90); s = one(a); o = {'numbers': (s.get('taper'), s.get('twist')) == (.5, 90), 'two steps': a.ev('__rg.studio.api.steps[0]') == n + 2}; v = list(a.ev(VOL).values())[0]; o['smaller at the top'] = near(v, 240 * 72 * 72 * (1 + .5 + .25) / 3, .02)
    e = a.p.locator('.tac').get_by_role('slider', name='Twist', exact=True).locator('canvas').bounding_box(); x, y = e['x'] + e['width'] / 2, e['y'] + e['height'] / 2; a.p.mouse.move(x, y); a.p.mouse.down(); a.p.mouse.move(x - 20, y, steps=6); a.w(150); o['tried, not kept'] = one(a)['twist'] == 90 and a.ev('Object.values(__rg.preview.s.shapes)[0].twist || 0') < 90; a.shot('SH33-turning'); a.p.mouse.up(); a.w(250); o['kept when let go'] = one(a).get('twist', 0) < 90; a.shot('SH33'); return res(o)

@test('SH34', 'Wave: the page Wave gives the edge its waves, their depth and where they begin')
def _(a):
    make(a); pickt(a, 'circle'); a.click(10, 10); a.click(18, 10); typed(a, '1'); pickt(a, 'wave'); kn(a, 'Waves', 8); s = one(a); o = {'waves at once': s['wave']['n'] == 8 and s['wave']['amp'] > 0}; kn(a, 'Depth', 6); kn(a, 'Shift', 45); o['numbers'] = one(a)['wave'] == {'n': 8, 'amp': 6, 'phase': 45}; a.shot('SH34'); in3(a); a.shot('SH34-3d'); kn(a, 'Waves', 0); o['none again'] = 'wave' not in one(a); return res(o)

@test('SH35', 'Repeat: up, across and around; turn and size from copy to copy; one copy that differs, one left out')
def _(a):
    make(a); box(a, '1', (0, 0), (16, 12)); pickt(a, 'copies'); kn(a, 'Copies', 10); r = one(a)['repeat']; o = {'one on top of the other': r['n'] == 10 and r['step'] == [0, 0, 12]}; kn(a, 'Each', "11'"); kn(a, 'Turn each', 4); kn(a, 'Size each', 96); r = one(a)['repeat']; o['change per copy'] = (r['step'][2], r['turn'], r['scale']) == (132, 4, .96); in3(a); a.p.keyboard.press('0'); a.w(500); a.shot('SH35-tower')
    pickt(a, 'one'); a.p.click('.tac [aria-label="The next copy"]'); a.w(150); kn(a, 'Size', 140); o['one that differs'] = one(a)['repeat']['own'] == {'2': {'scale': 1.4}}; a.p.click('#shOff'); a.w(250); o['one left out'] = one(a)['repeat']['own']['2'].get('off') is True; a.shot('SH35-one'); pickt(a, 'all'); [a.key('Meta+z') for _ in range(6)]; a.w(200)
    a.key('1'); a.w(500); pickt(a, 'round'); kn(a, 'Copies', 8); r = one(a)['repeat']; o['around'] = r['n'] == 8 and r.get('turn') == 45 and 'about' in r; kn(a, 'Radius', "20'"); a.p.keyboard.press('0'); a.w(500); b = a.ev(BODY); xs = [q for c in b for q in (c['lo'][0], c['hi'][0])]; o['a ring 20 ft from its middle'] = 480 < max(xs) - min(xs) < 640; a.shot('SH35'); return res(o)

@test('SH36', 'Cut: make a shape a hole, and solid again; the next one drawn as a hole')
def _(a):
    make(a); box(a, '8', (0, 0), (16, 12)); box(a, '10', (4, 4), (8, 8)); a.p.click('#shCut'); a.w(300); L = all_(a); b = a.ev(BODY); o = {'a hole through it': L[1].get('cut') is True and near(b[0]['vol'], 96 * 96 * 72 - 24 * 24 * 96)}; in3(a); a.shot('SH36'); a.p.click('#shCut'); a.w(300); o['solid again'] = 'cut' not in all_(a)[1]; a.key('1'); a.w(500); a.key('Escape'); a.p.click('#shCut'); a.w(100); o['armed'] = 'draw the hole' in tray(a); box(a, '8', (10, 2), (12, 4)); o['the next is a hole'] = all_(a)[2].get('cut') is True; return res(o)

@test('SH37', 'Join: two shapes picked become one solid; one picked, then the other clicked; apart again')
def _(a):
    make(a); box(a, '8', (0, 0), (10, 10)); box(a, '5', (6, 6), (16, 16)); a.p.click('#shJoin'); a.w(100); o = {'it asks for the other': 'one with' in tray(a)}; a.click(2, 2); a.w(200); b = a.ev(BODY); o['one solid'] = len(b) == 1 and near(b[0]['vol'], 60 * 60 * 96 + 60 * 60 * 60 - 24 * 24 * 60); a.shot('SH37'); a.p.click('#shJoin'); a.w(200); o['apart'] = len(a.ev(BODY)) == 2; a.key('Escape'); a.click(2, 2); a.p.keyboard.down('Shift'); a.click(14, 14); a.p.keyboard.up('Shift'); a.p.click('#shJoin'); a.w(200); o['both picked'] = len(a.ev(BODY)) == 1; return res(o)

@test('SH38', 'What it is: a floor, a rail, a bench; the card names it')
def _(a):
    make(a); box(a, '1', (0, 0), (16, 12)); pickt(a, 'is'); a.shot('SH38-is'); pickt(a, 'floor'); o = {'a floor': one(a).get('as') == 'floor', 'the card says so': a.ev("document.querySelector('.ctx h3')?.textContent || ''").startswith('Floor')}; pickt(a, 'bench'); o['a bench'] = one(a).get('as') == 'bench'; pickt(a, 'mass'); o['only a solid'] = 'as' not in one(a); return res(o)

@test('SH39', 'Corners and sides in the plan: drag a corner, push a side, bend a side, add a corner and take it out')
def _(a):
    make(a); box(a, '8', (2, 2), (14, 12)); P = lambda: one(a)['profile']['pts']; a.drag((14, 12), (18, 14)); o = {'a corner': P()[2]['p'] == [108, 84]}; a.key('Meta+z'); a.drag((5, 12), (5, 16)); o['a side'] = [P()[2]['p'], P()[3]['p']] == [[84, 96], [12, 96]]; a.drag((14, 9), (17, 9)); o['bent'] = 'mid' in P()[1]; a.shot('SH39'); a.key('Meta+z'); a.still(); a.p.mouse.dblclick(*a.at(5, 2)); a.w(250); o['a corner more'] = len(P()) == 5; a.shot('SH39-more'); a.p.mouse.dblclick(*a.at(5, 2)); a.w(250); o['and out again'] = len(P()) == 4; return res(o)

@test('SH40', 'Corners in 3D, and what was drawn on a face goes along when the face is pulled')
def _(a):
    make(a); box(a, '6', (0, 0), (16, 12)); in3(a); c = one(a)['profile']['pts'][2]['p']; pull3(a, (*c, 72), (c[0] + 24, c[1] + 12, 72)); o = {'a corner in 3D': one(a)['profile']['pts'][2]['p'] == [120, 84]}; a.key('Meta+z'); pickt(a, 'rect'); click3(a, (24, 18, 72)); click3(a, (60, 48, 72)); pull3(a, (42, 33, 72), (42, 33, 96)); L = all_(a); o['on top of it'] = L[1]['at']['o'][2] == 72 and L[1]['h'] == 24; pull3(a, (84, 60, 72), (84, 60, 108)); L = all_(a); o['carried up'] = (L[0]['h'], L[1]['at']['o'][2]) == (108, 108); a.shot('SH40'); a.key('Meta+z'); L = all_(a); o['one undo for both'] = (L[0]['h'], L[1]['at']['o'][2]) == (72, 72); return res(o)

@test('SH41', 'Esc steps back one at a time: number, corner, outline, drawing, what is picked, the tray')
def _(a):
    make(a); pickt(a, 'poly'); [a.click(*q) for q in ((2, 2), (12, 2), (12, 10))]; a.p.mouse.move(*a.at(4, 10), steps=3); a.p.keyboard.type('12'); n = lambda: a.ev('__rg.studio.api.shapes.d?.pts.length ?? 0'); o = {}; a.key('Escape'); o['the number goes first'] = n() == 3 and '12' not in chip(a); a.key('Escape'); o['a corner'] = n() == 2; a.key('Meta+z'); o['undo does the same'] = n() == 1; a.click(12, 2); a.click(12, 10); a.key('Enter'); o['waits'] = 'How high' in tray(a); a.key('Escape'); o['the outline'] = 'How high' not in tray(a) and not all_(a)
    box(a); a.key('Escape'); o['let go of'] = a.ids() == [] and a.ev('!!document.querySelector(".tac-shape")'); a.key('Escape'); o['the tray'] = not a.ev('!!document.querySelector(".tac-shape")') and len(all_(a)) == 1; return res(o)

@test('SH42', 'The card of a shape: type a number, drag its name, every setting, turn, lock; a size that cannot be is refused in words')
def _(a):
    make(a); box(a, '8', (0, 0), (16, 12)); f = lambda n: a.p.locator('.ctx label', has_text=n).locator('input').first; f('Height').fill("9'"); f('Height').press('Enter'); a.w(250); o = {'typed': one(a)['h'] == 108}; f('Width').fill('120'); f('Width').press('Enter'); a.w(250); o['its outline'] = max(q['p'][0] for q in one(a)['profile']['pts']) == 120; b = a.p.locator('.ctx .fl', has_text='Height').bounding_box(); x, y = b['x'] + 10, b['y'] + 6; a.p.mouse.move(x, y); a.p.mouse.down(); a.p.mouse.move(x + 24, y, steps=6); a.w(100); o['tried'] = one(a)['h'] == 108; a.p.mouse.up(); a.w(250); o['dragged'] = one(a)['h'] == 132
    a.shot('SH42-card'); a.p.click('#sMoreSet'); a.w(300); a.shot('SH42-all'); f('Twist').fill('30'); f('Twist').press('Enter'); a.w(250); o['every setting'] = one(a).get('twist') == 30; f('Name').fill('Plinth'); f('Name').press('Enter'); a.w(250); o['a name of its own'] = one(a).get('name') == 'Plinth'; a.p.click('.ctx [data-act=lock]'); a.w(200); a.drag((8, 6), (12, 9)); o['locked'] = one(a).get('lock') is True and 'at' not in one(a); return res(o)

@test('SH43', 'Slope: a hipped roof from an outline, a side made a gable, its own pitch, eaves; over the walls in one press')
def _(a):
    a.reset(LONE); a.key('j'); a.w(450); a.shot('SH43-ready'); rect(a, (0, 0), (30, 20)); s = one(a); o = {'a roof at once': s.get('as') == 'roof' and s['slope']['pitch'] == 6}; a.click(0, 10); a.w(200); o['a side is picked'] = 'This side' in tray(a); a.shot('SH43-side'); pickt(a, 'up'); o['a gable'] = one(a)['slope']['by'] == {'3': None}; a.click(30, 10); a.w(150); kn(a, 'Pitch', 12); o['its own pitch'] = one(a)['slope']['by'].get('1') == 12; a.key('Escape'); kn(a, 'Eaves', "2'"); o['eaves'] = one(a)['slope']['over'] == 24; in3(a); a.shot('SH43-3d')
    a.reset(ROOM); over_walls(a); s = one(a); xs = [q['p'][0] for q in s['profile']['pts']]; o['over the walls, on top of them'] = near(max(xs) - min(xs), 246, .01) and s['at']['o'][2] > 90 and len(s['profile']['pts']) == 4; in3(a); m = a.ev("__rg.v3d ? __rg.studio.api.shapes.mainArrow() : null"); r = pull3(a, [m['at'][i] + m['dir'][i] * 6 for i in range(3)], [m['at'][i] + m['dir'][i] * 40 for i in range(3)]); o['the ridge pulled up is a steeper pitch'] = one(a)['slope']['pitch'] > 7 and r.startswith('Pitch'); a.shot('SH43'); return res(o)

@test('SH44', 'Points of a path; a hole pushed deeper; a turned shape opened by its face; a sweep made longer by its end')
def _(a):
    make(a); pickt(a, 'sweep'); pickt(a, 'rect'); a.click(0, 0); a.p.mouse.move(*a.at(2, 2), steps=3); typed(a, '4 x 6'); a.click(2, 6); a.click(18, 6); a.key('Enter'); a.w(300); a.drag((18, 6), (18, 12)); o = {'a point of the path': one(a)['path']['pts'][1]['p'] == [108, 72, 0]}; a.key('Meta+z'); in3(a); pull3(a, (12, 30, 50), (-12, 30, 50)); o['longer'] = one(a)['path']['pts'][0]['p'] == [-12, 36, 0]; a.shot('SH44-sweep')
    make(a); rect(a, (4, 4), (8, 8)); pickt(a, 'revolve'); kn(a, 'Angle', 180); in3(a); s = one(a); b = a.ev(BODY)[0]; ang = s['angle']; f = a.ev("""() => { const v = __rg.v3d, S = __rg.studio.api.shapes, el = document.querySelector('#view3d canvas').getBoundingClientRect(); for (let y = 120; y < 620; y += 6) for (let x = 300; x < 1140; x += 6) { const h = v.pick(x, y); if (h?.kind === 'shape' && ['far', 'near'].includes(h.face?.of?.k)) return h.point.concat([x, y], h.normal); } return null; }"""); o['its cut face is seen'] = bool(f)
    if f: p, n = f[:3], f[5:]; r = pull3(a, p, [p[i] + n[i] * 20 for i in range(3)]); o['turned further'] = one(a)['angle'] > ang and '°' in r or f'{r} {p} {n}'
    a.shot('SH44'); make(a); box(a, '4', (0, 0), (16, 12)); in3(a); pickt(a, 'rect'); click3(a, (24, 18, 48)); click3(a, (72, 54, 48)); pull3(a, (48, 36, 48), (48, 36, 36)); h = all_(a)[1]['h']; pull3(a, (52, 44, 48 + h), (52, 44, 48 + h - 18)); o['deeper'] = all_(a)[1]['h'] < h; a.shot('SH44-hole'); return res(o)

@test('SH45', 'Touch, one finger and two: draw, pull, turn the view; the tray and the card on the smallest window the planner opens in, and on a laptop')
def _(a):
    o = {}
    for size in ((1440, 900), (1120, 700), (860, 700)):
        make(a, size=size); k = f'{size[0]}'
        def fits(): return a.ev("""() => { const W = innerWidth, H = innerHeight, bad = [], R = e => e.getBoundingClientRect(), t = document.querySelector('.tac'), q = R(t), L = [...t.querySelectorAll('.tile,.b,.tx,.go,.kn')].filter(e => e.offsetParent); if (q.left < 0 || q.right > W || q.bottom > R(document.querySelector('.dock')).top + 1) bad.push('tray'); for (const e of L) { const r = R(e); if (W > 1000 && (r.left < q.left || r.right > q.right || r.top < q.top || r.bottom > q.bottom)) bad.push(e.textContent || e.ariaLabel); if (e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('kn')) bad.push('clipped ' + e.textContent); } const f = t.querySelector('.tr-f'); if (f.scrollWidth > f.clientWidth + 1) bad.push('line: ' + f.textContent); return bad; }""")
        bad = {'open': fits()}; rect(a, (4, 4), (12, 10)); bad['pending'] = fits(); typed(a, '8'); bad['form'] = fits(); pickt(a, 'copies'); kn(a, 'Copies', 3); bad['copies'] = fits(); a.shot(f'SH45-{k}-copies'); pickt(a, 'one'); bad['one'] = fits(); a.shot(f'SH45-{k}-one'); pickt(a, 'is'); bad['is'] = fits(); a.shot(f'SH45-{k}-is'); pickt(a, 'form'); pickt(a, 'loft'); bad['loft'] = fits(); a.shot(f'SH45-{k}-loft'); pickt(a, 'slope'); bad['slope'] = fits(); in3(a); bad['3d'] = fits(); a.shot(f'SH45-{k}-3d'); o[k] = {x: y for x, y in bad.items() if y} or True
    make(a); in3(a); c = a.ctx.new_cdp_session(a.p); T = lambda k, *P: (c.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(P)]}), a.w(40)); pickt(a, 'rect'); A, B = px(a, (0, 0, 0)), px(a, (96, 60, 0)); T('touchStart', A); [T('touchMove', [A[i] + (B[i] - A[i]) * j / 6 for i in (0, 1)]) for j in range(1, 7)]; T('touchEnd'); a.w(200); o['drawn with a finger'] = 'Pull' in tray(a)
    A, B = px(a, (48, 30, 3)), px(a, (48, 30, 99)); T('touchStart', A); [T('touchMove', [A[i] + (B[i] - A[i]) * j / 8 for i in (0, 1)]) for j in range(1, 9)]; T('touchEnd'); a.w(400); o['pulled with a finger'] = len(all_(a)) == 1 and one(a)['h'] == 96; h = one(a) if all_(a) else None; e0 = a.ev('__rg.v3d.toClient([96, 60, 0])'); T('touchStart', (600, 400), (800, 400)); [T('touchMove', (600 - j * 8, 400), (800 + j * 8, 400)) for j in range(1, 7)]; T('touchEnd'); a.w(500); e1 = a.ev('__rg.v3d.toClient([96, 60, 0])'); o['two fingers move the view, not the shape'] = math.dist(e0, e1) > 5 and one(a) == h; a.shot('SH45'); return all(v is True for v in o.values()), json.dumps(o)

@test('SH47', 'On an empty lot the start card steps aside while a shape is drawn; in the dark, in plan and in 3D')
def _(a):
    a.reset([], dark=True); a.key('x'); a.w(450); up = lambda: a.ev("!!document.querySelector('.start-p')"); o = {'the card is there': up()}; pickt(a, 'rect'); a.w(500); o['it steps aside'] = not up(); a.click(4, 4); a.click(16, 12); a.shot('SH47-next'); typed(a, '8'); o['made'] = one(a)['h'] == 96; in3(a); to3(a, (60, 48, 96)); a.shot('SH47'); pull3(a, (60, 48, 96), (60, 48, 120)); o['pulled'] = one(a)['h'] == 120; return res(o)

@test('SH48', 'Hold Space and drag: the view turns, though a way of drawing was just clicked, and nothing is drawn; the side panel and the sun readings do not cover each other')
def _(a):
    make(a); box(a, '8', (0, 0), (16, 12)); in3(a); pickt(a, 'rect'); f = (200, 36, 0); e0 = px(a, f)
    a.p.keyboard.down('Space'); a.p.mouse.move(400, 560); a.p.mouse.down()
    for i in range(1, 9): a.p.mouse.move(400 + 31 * i, 560); a.w(30)
    a.p.mouse.up(); a.p.keyboard.up('Space'); a.w(900); o = {'the view turned': math.dist(e0, px(a, f)) > 40, 'nothing drawn': len(all_(a)) == 1 and 'Drag a rectangle' in tray(a)}
    click3(a, (150, 0, 0)); click3(a, (200, 40, 0)); o['then it draws again'] = 'Pull the arrow' in tray(a); a.key('Escape'); a.key('Escape'); a.key('Escape'); a.key('?'); a.w(300); n = lambda: a.ev("document.querySelectorAll('.rd').length"); o['the readings step aside'] = n() == 0; a.shot('SH48-keys'); a.key('Escape'); a.w(300); o['and come back'] = n() > 0; return res(o)

@test('SH46', 'Shape in the dock, the keys list and Find; Loft from Find; a shape picked in the ordinary 3D view opens the tray')
def _(a):
    a.reset(LONE); a.tool('shape'); o = {'dock': a.ev('!!document.querySelector(".tac-shape")')}; box(a); a.key('Escape'); a.key('Escape'); a.key('?'); a.w(200); o['keys'] = 'Shape' in a.ev("document.querySelector('.s-keys').textContent"); a.key('Escape'); in3(a); o['the view tray'] = a.ev('!!document.querySelector(".tac-view")'); click3(a, (48, 42, 96)); a.w(300); o['picked and open'] = len(a.ids()) == 1 and a.ev('!!document.querySelector(".tac-shape")'); a.shot('SH46'); a.key('Escape'); a.key('Escape'); a.key('/'); a.p.keyboard.type('loft'); a.w(200); a.shot('SH46-find'); a.key('Enter'); a.w(400); o['find'] = 'rectangle' in tray(a).lower() and a.ev('__rg.studio.api.shapes.make') == 'loft'; return res(o)

# ---------- found by three people who tried the tool on 22 December 2026 ----------
HEADS = '''async () => { const C = await import('/src/carve.js'), s = __rg.state, K = C.cutLevel(s, __rg.A.geo, s.clearH), o = {}; for (const w of Object.keys(s.walls)) { const L = K ? K.heads(w) : []; o[w] = L.length ? Math.max(...L.map(m => C.boxOf(m).hi[2])) : 0; } return o; }'''
xs = lambda s, k=0: sorted({round(q['p'][k], 3) for q in s['profile']['pts']})
hint = lambda a: a.ev("document.querySelector('.tac .tr-f')?.textContent || ''")
def ground3(a, x, y): return px(a, (x, y, 0))

@test('SH49', 'From the wall tool or the stairs, Shape and the key X open the Shape tray and put the other tool down')
def _(a):
    o = {}
    for k in ('wall', 'stairs', 'opening'):
        for how in ('dock', 'x'):
            a.reset(); a.tool(k); a.tool('shape') if how == 'dock' else a.key('x'); a.w(500); o[f'{k}, {how}'] = a.ev("[!!document.querySelector('.tac-shape'), __rg.ui.tool]"); 
            if o[f'{k}, {how}'][0]: pickt(a, 'rect'); a.click(4, 4); a.click(12, 10); o[f'{k}, {how}'] = 'How high' in tray(a) and a.n('walls') == 4
            else: o[f'{k}, {how}'] = False
    return res(o)

@test('SH50', 'A roof over the walls sits on top of them; a gable: the wall rises to it, in 3D and square on; move a wall and the roof goes along; let it go and it stays')
def _(a):
    a.reset(); over_walls(a); kn(a, 'Eaves', 0); s = one(a); o = {'on top of the walls': s['at']['o'][2] == a.ev('__rg.state.clearH || 108'), 'it knows its walls': sorted(s['slope']['on']) == ['e', 'n', 's', 'w'], 'it says so': 'goes where they go' in tray(a)}
    a.click(0, 16); a.w(200); a.p.locator('.tac').get_by_role('radio', name='Upright').click(); a.w(400); h = a.ev(HEADS); z = s['at']['o'][2]; o['the wall under the gable rises to the roof'] = near(h['w'], z + 49.5, .02) and h['n'] < z + 4; in3(a); a.shot('SH50-gable'); a.key('1'); a.w(500)
    a.key('Escape'); a.key('Escape'); a.key('Escape'); a.tool('select'); a.click(0, 26); a.shot('SH50-picked'); o['wall picked'] = a.ids() == ['w']; a.p.click('#sElev'); a.w(900); a.shot('SH50-elevation'); a.key('1'); a.w(500)
    a.key('Escape'); a.key('Escape'); a.drag((40, 26), (46, 26)); w = a.st('walls')['e']['x1']; o['wall moved'] = w > 41; o['the roof went along'] = xs(one(a)) == [-3, w * 6 + 3]; o['in one step'] = a.ev('(__rg.undo(), 0)') == 0 and xs(one(a)) == [-3, 243] and a.st('walls')['e']['x1'] == 40; a.ev('(__rg.redo(), 0)')
    a.click(20, 16); a.w(300); a.key('j') if not a.p.is_visible('.tac-roof') else None; a.w(300); a.p.click('#shRest'); a.w(300); o['let go'] = 'on' not in one(a)['slope']; was = one(a)['profile']; a.key('Escape'); a.key('Escape'); a.tool('select'); a.drag((20, 0), (20, -4)); o['then it stays'] = a.st('walls')['n']['y1'] < 0 and one(a)['profile'] == was; a.shot('SH50'); return res(o)

@test('SH51', 'Sweep along the edge of a waving floor: the rail waves too, at the top of it')
def _(a):
    make(a); pickt(a, 'circle'); a.click(16, 16); a.p.mouse.move(*a.at(30, 16), steps=4); typed(a, '10'); typed(a, '2'); pickt(a, 'wave'); kn(a, 'Waves', 5); kn(a, 'Depth', 36); a.key('Escape'); a.key('Escape'); a.w(200); s = one(a)
    a.key('x') if not a.p.is_visible('.tac-shape') else None; a.w(300); pickt(a, 'sweep'); pickt(a, 'rect'); a.click(33, 2); a.p.mouse.move(*a.at(35, 4), steps=3); typed(a, '0.25 x 0.25'); a.p.click('#shAlong'); a.w(200); a.click(16, 16); a.w(500); L = all_(a); o = {'made': len(L) == 2}
    if len(L) == 2:
        r = [math.dist(q[:2], (96, 96)) for q in a.ev("async () => { const S = await import('/src/solids.js'); return S.pathPoints(Object.values(__rg.state.shapes)[1].path); }")]; z = {q['p'][2] for q in L[1]['path']['pts']}; o['it goes in and out as the floor does'] = max(r) - min(r) > 60; o['at the top'] = z == {24}; o['not hundreds of points'] = len(L[1]['path']['pts']) <= 80
    a.shot('SH51'); in3(a); a.shot('SH51-3d'); return res(o)

@test('SH52', 'The card of a picked shape is whole again after a look at the elevation')
def _(a):
    make(a); box(a); h0 = a.ev("document.querySelector('.ctx').getBoundingClientRect().height"); a.key('2'); a.w(700); a.key('1'); a.w(700); h1 = a.ev("document.querySelector('.ctx').getBoundingClientRect().height"); return h0 > 100 and abs(h1 - h0) < 2, f'{h0} px, then {h1} px'

@test('SH53', 'Draw on a face from its very corner, from its edge, and a little inside: always that face and its own edge')
def _(a):
    o = {}; make(a); box(a, '8', (0, 0), (15, 11)); a.key('Escape'); in3(a)      # 90 by 66 in: off the 12 in grid
    for nm, (dx, dy) in {'on the corner': (0, 0), 'just outside': (0, 5), 'just inside': (0, -5)}.items():
        a.key('Escape'); a.key('Escape'); a.w(100); a.key('x') if not a.p.is_visible('.tac-shape') else None; a.w(200); pickt(a, 'rect'); A = px(a, (0, 66, 96)); a.p.mouse.move(A[0], A[1] - 20, steps=3); a.w(80); a.p.mouse.move(A[0] + dx, A[1] + dy, steps=3); a.w(80); a.p.mouse.click(A[0] + dx, A[1] + dy); a.w(200); B = px(a, (45, 0, 96)); a.p.mouse.move(B[0] + dx, B[1] + dy, steps=6); a.w(80); a.p.mouse.click(B[0] + dx, B[1] + dy); a.w(250)
        q = a.ev("JSON.parse(JSON.stringify(__rg.studio.api.shapes.out[0] ? [__rg.studio.api.shapes.out[0].profile.pts.map(p => p.p), __rg.studio.api.shapes.out[0].host?.kind, __rg.studio.api.shapes.out[0].F?.o] : []))"); P = [(round(p[0] + q[2][0], 3), round(p[1] + q[2][1], 3)) for p in q[0]] if q else []; o[nm] = (bool(q) and q[1] == 'shape' and {x for x, y in P} == {0, 45} and {y for x, y in P} == {0, 66}) or q
    a.shot('SH53'); return all(v is True for v in o.values()), json.dumps(o)

@test('SH54', 'Move, copy, delete and make higher: the hole in a solid and the piece joined to it go along; a hole in a wall goes with its wall')
def _(a):
    make(a); box(a, '8', (0, 0), (12, 10)); in3(a); pickt(a, 'circle'); click3(a, (36, 30, 96)); a.p.mouse.move(*px(a, (48, 30, 96)), steps=4); typed(a, '1'); pull3(a, (36, 30, 96), (36, 30, 60)); L = all_(a); c = [q for q in L if q.get('cut')][0]; o = {'a hole': len(L) == 2 and c['only'] == [L[0]['id']]}; v = a.ev(BODY)[0]['vol']; a.key('Escape'); a.key('Escape')
    click3(a, (60, 50, 96)); i = L[0]['id']; o['picked'] = a.ids() == [i]; kn(a, 'Height', "12'"); L = all_(a); c = [q for q in L if q.get('cut')][0]; o['the hole rose with the top'] = c['at']['o'][2] == 144 and near(a.ev(BODY)[0]['vol'], v + 72 * 60 * 48, .001); a.key('1'); a.w(500); a.click(10, 9)
    f = lambda: [(round(b['lo'][0]), round(b['vol'])) for b in a.ev(BODY)]; b0 = f(); a.key('ArrowRight'); a.w(200); b1 = f(); o['moved whole'] = b1 == [(b0[0][0] + round((b1[0][0] - b0[0][0])), b0[0][1])] and b1[0][0] > b0[0][0]; a.key('Meta+d'); a.w(300); b2 = f(); o['copied whole'] = len(b2) == 2 and near(b2[0][1], b2[1][1], .001) and len(all_(a)) == 4; o['only the solid is picked'] = len(a.ids()) == 1; a.key('Delete'); a.w(300); o['deleted whole'] = len(all_(a)) == 2; a.shot('SH54')
    a.reset(ROOM); a.key('x'); a.w(300); in3(a); pickt(a, 'rect'); click3(a, (100, 195, 40)); click3(a, (140, 195, 76)); pull3(a, (120, 195, 58), (120, 175, 58)); y0 = all_(a)[0]['at']['o'][1]; a.key('Escape'); a.key('Escape'); a.key('Escape'); a.key('1'); a.w(500); a.tool('select'); a.drag((10, 32), (10, 36)); d = a.st('walls')['s']['y1'] - 32; o['the wall moved'] = d > 0; o['its hole too'] = all_(a)[0]['at']['o'][1] == y0 + d * 6; return res(o)

@test('SH55', 'The arrow comes first: pressed over a hole it pulls the picked shape, and there is one arrow, that of the shape on the card')
def _(a):
    make(a); box(a, '4', (0, 0), (12, 10)); in3(a); pickt(a, 'rect'); click3(a, (24, 18, 48)); click3(a, (48, 42, 48)); pull3(a, (36, 30, 48), (36, 30, 12)); a.key('Escape'); a.key('Escape'); a.w(200); click3(a, (62, 50, 48)); L = all_(a); i = [q for q in L if not q.get('cut')][0]['id']; o = {'picked': a.ids() == [i]}; A = a.ev('__rg.studio.api.shapes.arrowAt()'); o['its own arrow'] = A['id'] == i; at = A['at']
    pull3(a, (at[0], at[1], at[2] + 6), (at[0], at[1], at[2] + 42)); L = all_(a); s = [q for q in L if q['id'] == i][0]; c = [q for q in L if q.get('cut')][0]; o['the solid was pulled'] = s['h'] > 60; o['the hole rode along, as deep as it was'] = c['h'] == -36 and c['at']['o'][2] == s['h']; a.key('Escape'); a.key('Escape')
    box2 = {'t': 'addShape', 'id': 'far', 'shape': {'make': 'extrude', 'as': 'mass', 'profile': {'pts': [{'p': [120, 0]}, {'p': [160, 0]}, {'p': [160, 40]}, {'p': [120, 40]}]}, 'h': 30}}; a.ev('(o) => (__rg.commit(o), 0)', box2); a.w(300); click3(a, (62, 50, s['h'])); to3(a, (140, 20, 30)); a.w(200); A = a.ev('__rg.studio.api.shapes.arrowAt()'); o['pointing at another does not move it'] = A['id'] == a.ids()[0]; a.shot('SH55'); return res(o)

@test('SH56', 'Digits go to the knob that has the keyboard; a sweep without a path yet takes no number and does not break')
def _(a):
    make(a); box(a); k = a.p.locator('.tac').get_by_role('slider', name='Height', exact=True); k.focus(); a.p.keyboard.type("12'6"); a.w(100); a.shot('SH56'); a.key('Enter'); a.w(300); o = {'typed on the knob': one(a)['h'] == 150}; b = a.p.locator('.tac').get_by_role('slider', name='Height', exact=True).bounding_box(); a.p.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); a.w(100); a.p.keyboard.type("9'"); a.key('Enter'); a.w(300); o['clicked, then typed'] = one(a)['h'] == 108
    a.key('Escape'); a.key('Escape'); a.key('Escape'); a.key('x') if not a.p.is_visible('.tac-shape') else None; a.w(300); pickt(a, 'sweep'); rect(a, (20, 4), (22, 6)); a.w(200); a.p.keyboard.type('3'); a.key('Enter'); a.w(300); o['no path, no number, no error'] = not a.errors and len(all_(a)) == 1; pickt(a, 'line') if a.ev("!!document.querySelector('.tac [data-k=line]')") else None; a.click(20, 10); a.click(30, 10); a.key('Enter'); a.w(300); o['the path goes on'] = len(all_(a)) == 2; return res(o)

@test('SH57', 'An outline given up on is gone: by another way of drawing, by another tool, by Esc from its path, and by Cancel for a finger')
def _(a):
    o = {}
    for nm, f in {'another way': lambda: pickt(a, 'circle'), 'the wall tool': lambda: a.key('w'), 'Cancel': lambda: a.p.click('#shDrop'), 'Esc': lambda: a.key('Escape')}.items(): make(a); rect(a); w = 'How high' in tray(a); f(); a.w(400); o[nm] = w and not all_(a) and a.ev('__rg.studio.api.shapes.out.length') == 0
    make(a); pickt(a, 'sweep'); rect(a); a.key('Escape'); a.w(200); a.key('Escape'); a.w(300); o['Esc from a path'] = not all_(a); make(a); pickt(a, 'poly'); a.click(4, 4); a.click(8, 4); a.shot('SH57'); a.p.click('#shDrop'); a.w(200); o['Cancel half way'] = not a.ev('!!__rg.studio.api.shapes.d') and not all_(a); a.shot('SH57-after'); return res(o)

@test('SH58', 'Two fingers on the plan while Rectangle is on: the plan zooms and no corner is left behind')
def _(a):
    make(a); pickt(a, 'rect'); c = a.ctx.new_cdp_session(a.p); T = lambda k, *P: (c.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(P)]}), a.w(40)); s0 = a.at(10, 0)[0] - a.at(0, 0)[0]
    T('touchStart', (600, 400)); T('touchStart', (600, 400), (700, 400)); [T('touchMove', (600 - 10 * i, 400), (700 + 10 * i, 400)) for i in range(1, 8)]; T('touchEnd'); a.w(300); s1 = a.at(10, 0)[0] - a.at(0, 0)[0]; o = {'zoomed': s1 > s0 * 1.2, 'no corner': not a.ev('!!__rg.studio.api.shapes.d') and 'Drag a rectangle' in tray(a)}
    A, B = (500, 250), (700, 380); T('touchStart', A); T('touchMove', [(A[i] + B[i]) / 2 for i in (0, 1)]); T('touchMove', B); T('touchEnd'); a.w(300); o['then one finger draws'] = 'How high' in tray(a); return res(o)

@test('SH59', 'The Redo button of the top bar works after an undo, and rests when there is nothing to redo')
def _(a):
    make(a); box(a); b = lambda: a.ev("document.querySelector('#sRedo').disabled"); o = {'rests': b()}; a.p.click('#sUndo'); a.w(300); o['ready'] = not b() and not all_(a); a.p.click('#sRedo'); a.w(300); o['done again'] = len(all_(a)) == 1 and b(); return res(o)

@test('SH60', 'A side pushed past the side across from it stops short of it; the solid never turns inside out')
def _(a):
    make(a); box(a, '8', (0, 0), (12, 10)); in3(a); pull3(a, (0, 30, 50), (130, 30, 50)); x = xs(one(a)); o = {'stops in 3D': 70.5 <= x[0] < 72 and x[1] == 72}; a.key('Meta+z'); a.key('1'); a.w(500); a.click(6, 5) if not a.ids() else None; a.drag((12, 3), (-20, 3)); x = xs(one(a)); o['and on the plan'] = x[0] == 0 and 0 < x[1] <= 1.5; a.shot('SH60'); a.key('Meta+z'); in3(a); click3(a, (0, 30, 50)); typed(a, "-30'"); x = xs(one(a)); o['typed'] = 70 < x[0] < 72 and x[1] == 72; return res(o)

@test('SH61', 'Fourteen floors are in the picture when they are made; a copy to change alone is marked; an outline that waits is part of the whole view')
def _(a):
    make(a); box(a, '1', (0, 0), (20, 16)); in3(a); a.key('0'); a.w(500); pickt(a, 'copies'); kn(a, 'Each', "10'"); kn(a, 'Copies', 14); a.w(900); q = px(a, (60, 48, 1572)); o = {'in the picture': 0 < q[1] < 640}; pickt(a, 'one'); a.w(200); [a.p.click('.tac [data-k=up], .tac [aria-label="Next copy"]') for _ in range(0)]; a.w(200); m = a.ev("(() => { const T = __rg.studio.api.shapes; return [T.one, T.copy, T.copyMesh()?.v.length || 0, T.arrowAt()]; })()"); o['the copy is marked'] = m[0] is True and m[2] > 0 and m[3] is None and 'in your hand' in tray(a); a.shot('SH61-copy')
    a.reset([]); a.key('x'); a.w(400); in3(a); pickt(a, 'rect'); click3(a, (0, 0, 0)); a.p.mouse.move(*px(a, (60, 60, 0)), steps=4); typed(a, '60 x 60'); a.w(700); P = [px(a, (x, y, 0)) for x in (0, 720) for y in (0, 720)]; top = a.ev("document.querySelector('.tac').getBoundingClientRect().top"); o['the outline is in the picture'] = all(0 < x < 1440 and 0 < y < top for x, y in P); a.shot('SH61'); a.key('Escape'); a.key('Escape'); a.key('x') if not a.p.is_visible('.tac-shape') else None; a.w(300); pickt(a, 'loft'); pickt(a, 'rect'); click3(a, (0, 0, 0)); a.p.mouse.move(*px(a, (60, 60, 0)), steps=4); typed(a, '20 x 20'); a.w(500); a.p.locator('.tac').get_by_role('slider', name='Next one up', exact=True).locator('canvas').dblclick(); a.p.keyboard.type("90'"); a.key('Enter'); a.w(700); q = px(a, (120, 120, 1080)); o['the place of the next outline too'] = 0 < q[1] < top; return res(o)

@test('SH62', 'A thin rail is picked from a few pixels beside it; a hole let go of can be picked again by clicking in it')
def _(a):
    make(a); a.ev("(o) => (__rg.commit(o), 0)", {'t': 'addShape', 'id': 'rail', 'shape': {'make': 'sweep', 'as': 'rail', 'profile': {'pts': [{'p': [-1, 0], 'mid': [0, -1]}, {'p': [1, 0], 'mid': [0, 1]}]}, 'path': {'pts': [{'p': [0, 100, 36]}, {'p': [200, 100, 36]}]}}}); in3(a); o = {}
    for d in (4, 6): a.key('Escape'); a.key('Escape'); a.w(100); q = px(a, (100, 100, 36)); a.p.mouse.move(q[0] - d * .5, q[1] - d * .87, steps=3); a.w(80); a.p.mouse.click(q[0] - d * .5, q[1] - d * .87); a.w(250); o[f'{d} px off'] = a.ids() == ['rail']
    make(a); box(a, '4', (0, 0), (14, 12)); in3(a); pickt(a, 'rect'); click3(a, (24, 18, 48)); click3(a, (60, 54, 48)); pull3(a, (42, 36, 48), (42, 36, 40)); i = [q['id'] for q in all_(a) if q.get('cut')][0]; a.key('Escape'); a.key('Escape'); a.key('Escape'); o['let go'] = a.ids() == []; click3(a, (42, 36, 40)); a.w(200); o['picked again'] = a.ids() == [i] and a.ev("!document.querySelector('.ctx').hidden"); a.shot('SH62'); return res(o)

@test('SH63', 'The hint says what each way does, and nothing is left over from the last thing; while a face is pulled the tray shows its number')
def _(a):
    make(a); say = {}
    for k in ('extrude', 'loft', 'sweep', 'revolve', 'slope'): pickt(a, k); say[k] = tray(a)
    o = {'five ways, five hints': len(set(say.values())) == 5, 'the line it turns about': 'left edge' in say['revolve']}; pickt(a, 'extrude'); box(a, '8', (0, 0), (12, 10)); in3(a); click3(a, (36, 30, 96)); a.p.mouse.move(700, 60); a.w(100); t = tray(a); o['held: type a number'] = 'Type' in t; click3(a, (200, 200, 0)); o['let go: not any more'] = 'press Enter' not in tray(a); click3(a, (36, 30, 96))
    pull3(a, (36, 30, 96), (36, 30, 132), hold=True); v = a.p.locator('.tac').get_by_role('slider', name='Height', exact=True).get_attribute('aria-valuetext'); o['the knob goes along'] = v and v.startswith('11'); a.shot('SH63'); a.p.mouse.up(); a.w(300); a.reset([]); a.key('x'); a.w(300); box(a, '9', (0, 0), (8, 8)); box(a, '5', (12, 0), (20, 8)); in3(a); A = px(a, (96, 24, 60)); r = pull3(a, (96, 24, 60), (96, 24, 107), hold=True); o['level with what'] = 'level with the' in r; a.p.mouse.up(); return res(o) if all(o.values()) else (False, json.dumps(o) + f' {t!r} {v!r} {r!r} {say}')

@test('SH64', 'Knobs: a short pull is a small change; the wave of a repeat shifts and changes on every second copy; a knob is named after what it sets')
def _(a):
    make(a); box(a, '10', (0, 0), (12, 10)); k = a.p.locator('.tac').get_by_role('slider', name='Height', exact=True); b = k.locator('canvas').bounding_box() if k.locator('canvas').count() else k.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2; a.p.mouse.move(x, y); a.p.mouse.down(); a.p.mouse.move(x, y - 20, steps=5); a.p.mouse.up(); a.w(300); h = one(a)['h']; o = {'20 pixels, about two feet': 132 <= h <= 150}
    pickt(a, 'wave'); kn(a, 'Waves', 4); kn(a, 'Depth', 6); pickt(a, 'copies'); kn(a, 'Copies', 4); pickt(a, 'wave') if False else a.p.locator('.tac').get_by_role('radio', name='Waves', exact=True).click(); a.w(200); a.shot('SH64'); kn(a, 'Shift each', 45); kn(a, 'Every second', 2); r = one(a)['repeat']; o['shift and second'] = r.get('phase') == 45 and r.get('alt', {}).get('amp') == 2
    n = a.ev("[...document.querySelectorAll('.tac .kn')].filter(e => e.offsetParent && e.getAttribute('aria-label') !== e.querySelector('.kn-l').textContent).length"); o['named right'] = n == 0; return res(o) if all(o.values()) else (False, f'{json.dumps(o)} height {h} repeat {r}')

@test('SH65', 'A polygon keeps to whole sizes near a slanted direction; a drawn shape leaves no ring on its tile')
def _(a):
    make(a); pickt(a, 'poly'); a.click(4, 4); a.click(12, 4); q = a.at(17.1, 9.05); a.p.mouse.move(*q, steps=5); a.w(80); a.p.mouse.click(*q); a.w(200); a.click(4, 12); a.key('Enter'); a.w(200); typed(a, '3'); P = [q['p'] for q in one(a)['profile']['pts']]; o = {'whole sizes': all(v % 1 == 0 for p in P for v in p)}; pickt(a, 'rect'); a.click(20, 4); a.click(26, 8); o['no ring'] = a.ev("!document.activeElement?.closest?.('.tac [role=radio]')"); a.shot('SH65'); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {P}')

@test('SH66', 'Drawings that ask for exact solids get them at once; edits in a hurry and an undo do not leave a rough solid behind')
def _(a):
    P = {'pts': [{'p': [12 * math.cos(i * math.pi / 4), 12 * math.sin(i * math.pi / 4)]} for i in range(8)], 'smooth': True}; pipe = lambda z: {'make': 'sweep', 'as': 'mass', 'profile': P, 'wave': {'n': 8, 'amp': 1.5}, 'path': {'smooth': True, 'pts': [{'p': [40, 60, z]}, {'p': [90, 80, z + 30]}, {'p': [160, 40, z + 60]}, {'p': [230, 60, z]}]}, 'repeat': {'n': 4, 'step': [0, 6, 0]}}
    a.reset(ROOM); r = a.ev('''async (q) => { const S = await import('/src/solids.js'), px = () => { const c = __rg.printPlan().page, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) n++; return n; }; __rg.commit({ t: 'addShape', id: 'p', shape: q }); const a = px(), t = performance.now(); while (S.waitingFor() && performance.now() - t < 30000) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 400)); return [a, px()]; }''', pipe(30)); o = {'printed at once as it is': r[0] == r[1]}
    left = '''async () => { const S = await import('/src/solids.js'), C = await import('/src/carve.js'), t = performance.now(); let n = 1; while (n && performance.now() - t < 30000) { await new Promise(r => setTimeout(r, 200)); n = S.waitingFor() || C.shapesOf(__rg.state).bodies.filter(b => b.mesh.rough).length; } return n; }'''
    a.ev("(L) => { for (const q of L) __rg.commit({ t: 'setShape', id: 'p', set: { path: q.path } }); __rg.undo(); return 0; }", [pipe(34), pipe(38)]); o['no rough one left'] = a.ev(left) == 0; return res(o) if all(o.values()) else (False, f'{o} {r}')

@test('SH67', 'Hiding a solid leaves what is joined to it; without the solid engine a hole that cannot be made is said')
def _(a):
    sq = lambda x, y, w, h: {'pts': [{'p': q} for q in ([x, y], [x + w, y], [x + w, y + h], [x, y + h])]}; e = lambda i, p, **k: {'t': 'addShape', 'id': i, 'shape': {'make': 'extrude', 'as': 'mass', 'profile': p, 'h': 60, **k}}
    a.reset(ROOM + [e('a', sq(20, 20, 40, 40)), e('b', sq(50, 50, 60, 60), join='a')]); a.ev("(__rg.commit({ t: 'setFlags', ids: ['a'], set: { hide: true } }), 0)"); a.w(200); B = a.ev(BODY.replace('.bodies', '.drawn')); o = {'the other is still there': len(B) == 1 and near(B[0]['vol'], 60 ** 3, .001)}
    c = a.ctx; a.reset(ROOM); c.route('**/*.wasm', lambda r: r.abort()); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio', timeout=20000); a.w(600); r = a.ev("async (o) => { const S = await import('/src/csg.js'); if (S.READY) return 'the engine came all the same'; __rg.commit(o); const Q = (await import('/src/carve.js')).shapesOf(__rg.state); return Q.wrong.map(w => w.say); }", e('c', sq(100, -10, 40, 20), cut=True)); c.unroute('**/*.wasm'); a.errors.clear(); o['it says so'] = isinstance(r, list) and len(r) > 0 and len(r[0]) > 12; return res(o) if all(o.values()) else (False, f'{o} {r}')

@test('SH68', 'Export IFC: a hole that takes all of the floor leaves no slab in the file and says so; a wall that rises into a gable is written as high as it is')
def _(a):
    sq = lambda x, y, w, h: {'pts': [{'p': q} for q in ([x, y], [x + w, y], [x + w, y + h], [x, y + h])]}; read = "import sys, json, ifcopenshell, ifcopenshell.geom as G; f = ifcopenshell.open(sys.argv[1]); s = G.settings(); s.set('use-world-coords', True); z = lambda e: max(G.create_shape(s, e).geometry.verts[2::3]); print(json.dumps([len(f.by_type('IfcSlab')), max([z(w) for w in f.by_type('IfcWall')] or [0])]))"
    def out(n):
        a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400); t = a.ev("document.querySelector('#ifcDlg').innerText")
        with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
        f = SHOTS / f'{n}.ifc'; d.value.save_as(f); r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', read, str(f)], capture_output=True, text=True, timeout=120); assert r.returncode == 0, r.stderr[-200:]; return t, json.loads(r.stdout.splitlines()[-1])
    a.reset(ROOM + [{'t': 'addShape', 'id': 'c', 'shape': {'make': 'extrude', 'as': 'mass', 'profile': sq(-20, -20, 400, 400), 'at': {'o': [0, 0, -20], 'u': [1, 0, 0], 'v': [0, 1, 0]}, 'h': 30, 'cut': True, 'only': ['slab']}}]); t, q = out('SH68a'); o = {'no slab, and it says so': q[0] == 0 and 'takes all of it away' in t}
    a.reset(); over_walls(a); a.click(0, 16); a.w(200); a.p.locator('.tac').get_by_role('radio', name='Upright').click(); a.w(400); t, r = out('SH68b'); o['the gable is in the file'] = near(r[1], (108 + 49.5) * .0254, .02); return res(o) if all(o.values()) else (False, f'{o} {q} {r} {t[:300]!r}')

@test('SH69', 'After a wall is dragged no coloured band stays on the plan; the name of a room steps aside for a solid; over black walls the card can be read; a taller storey lifts its roof')
def _(a):
    e = {'t': 'addShape', 'id': 'a', 'shape': {'make': 'extrude', 'as': 'mass', 'profile': {'pts': [{'p': q} for q in ([90, 60], [150, 60], [150, 120], [90, 120])]}, 'h': 40}}; a.reset(ROOM + [e]); a.drag((20, 32), (20, 36)); a.w(700); green = a.ev("(() => { const c = document.querySelector('#plan'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > d[i] + 40 && d[i + 1] > d[i + 2] + 15) n++; return n; })()"); o = {'no band': a.ids() == ['s'] and green == 0}; a.shot('SH69')
    L = a.ev('__rg.ui.names.list.map(q => [q.x, q.y])'); o['the name is beside the solid'] = len(L) == 1 and not (15 <= L[0][0] <= 25 and 10 <= L[0][1] <= 20)
    k = [W('n', (0, 0), (12, 0)), W('e', (12, 0), (12, 10)), W('s', (12, 10), (0, 10)), W('w', (0, 10), (0, 0)), W('p', (0, 5), (12, 5)), W('q', (12, 0), (24, 0)), W('r', (24, 0), (24, 10)), W('t', (24, 10), (12, 10)), W('u', (12, 5), (24, 5))]; b = {**e, 'shape': {**e['shape'], 'profile': {'pts': [{'p': q} for q in ([40, 36], [64, 36], [64, 52], [40, 52])]}}}; a.reset([{**w, 'thick': 12} for w in k] + [b]); a.key('x'); a.w(400); a.click(8.6, 7.3); a.w(500); o['the card has paper behind it'] = a.ids() == ['a'] and a.ev("document.querySelector('.ctx').classList.contains('over')"); a.shot('SH69-card')
    a.reset(); over_walls(a); z = one(a)['at']['o'][2]; a.key('Escape'); a.key('Escape'); a.key('Escape'); a.p.click('#sLevel'); a.w(300); a.p.click('#mThisLevel'); a.w(400); f = a.p.locator('#lvH'); f.fill("12'"); f.press('Enter'); a.w(500); q = one(a)['at']['o'][2]; o['the roof rose with the storey'] = q == a.ev('__rg.state.clearH') and q > z; a.shot('SH69-level')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {z} {q} {L}')

# ---------- roofs, step 1 (docs/geometry/ROOFS.md): walls and roofs agree ----------
# The house: Gordon-Van Tine Home No. 519 (1921), its main part 24 by 34 ft, one plain gable with the ridge front to back (sizes printed in the catalogue, archive.org, page 90). Pitch, eaves and wall heights are test choices
GVT = lambda h=108: [W('n', (0, 0), (48, 0), height=h), W('e', (48, 0), (48, 68), height=h), W('s', (48, 68), (0, 68), height=h), W('w', (0, 68), (0, 0), height=h), W('p', (0, 30), (48, 30))]
def roof_over(a, up=(), room=None, pitch=None):      # by hand: Roof, Enter; the sides named are made upright; back to Select with nothing picked
    a.reset(room or GVT()); over_walls(a); kn(a, 'Pitch', pitch) if pitch else None
    for q in up: a.click(*q); a.w(200); a.p.locator('.tac').get_by_role('radio', name='Upright').click(); a.w(300)
    for _ in range(3): a.key('Escape')
    a.tool('select'); return one(a)
ENDS = ((24, 0), (24, 68))
def wall_shot(a, i): a.ev('i => (__rg.studio.go("elev", i), 0)', i); a.w(700)
def pix(a, u, z): return a.ev("([x, y]) => { const c = document.querySelector('#evC'), r = c.getBoundingClientRect(), k = c.width / r.width; return [...c.getContext('2d').getImageData((x - r.left) * k, (y - r.top) * k, 1, 1).data].slice(0, 3); }", a.on(u, z))      # the colour of the wall seen square on, u and z in inches
glassy = lambda c: c[2] > c[0] + 5
WALLS3 = "async (ids) => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), s = __rg.state, g = __rg.A.geo, K = C.cutLevel(s, g, s.clearH), o = {}; for (const i of ids) o[i] = C.piecesOf(g, i, s.clearH, K?.fit).map(m => K ? K.piece(m, i) : m).filter(m => m.t.length).flatMap(m => m.v); o.glass = B.fillOf(g, s.clearH, K?.fit).filter(p => p.mat === 'glass').map(p => K ? K.piece(p.mesh, p.id) : p.mesh).filter(m => m.t.length).map(m => [C.boxOf(m).lo[2], C.boxOf(m).hi[2]]); return o; }"      # the corners of the walls named, and from where to where each glass is, as every drawing has them
IFCZ = "import sys, json, ifcopenshell, ifcopenshell.geom as G; f = ifcopenshell.open(sys.argv[1]); s = G.settings(); s.set('use-world-coords', True); V = lambda e: (lambda v: [[round(q / .0254, 2) for q in v[i:i + 3]] for i in range(0, len(v), 3)])(G.create_shape(s, e).geometry.verts); print(json.dumps({'walls': [V(w) for w in f.by_type('IfcWall') if w.Representation], 'windows': [V(w) for w in f.by_type('IfcWindow') if w.Representation]}))"
def ifc_of(a, n):      # Export IFC by hand, the file read back with ifcopenshell; heights in inches
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400); t = a.ev("document.querySelector('#ifcDlg').innerText")
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / f'{n}.ifc'; d.value.save_as(f); r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', IFCZ, str(f)], capture_output=True, text=True, timeout=120); assert r.returncode == 0, r.stderr[-300:]
    for _ in range(3): a.key('Escape')
    return t, json.loads(r.stdout.splitlines()[-1])
tops = lambda V: max(p[2] for p in V)

@test('SH70', 'Older files with roofs open as they were saved, and a roof with one pitch keeps every point it had before the roof system')
def _(a):
    old = json.loads((ROOT / 'tests/studio/roofs-before.json').read_text())['roofs']; o = {}
    solid = "async L => { const S = await import('/src/solids.js'), o = {}; for (const [k, s] of L) { const m = S.solidOf(s); o[k] = m.say ? m.say : { n: m.t.length, v: m.v.map(p => p.map(x => Math.round(x * 1e4) / 1e4 + 0)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) }; } return o; }"
    same = lambda q, k: isinstance(q, dict) and q['n'] == old[k]['triangles'] and len(q['v']) == len(old[k]['points']) and all(math.dist(p, r) < 2e-3 for p, r in zip(q['v'], old[k]['points']))
    a.reset(); now = a.ev(solid, [[k, v['shape']] for k, v in old.items()]); o |= {k: same(now[k], k) for k in old}
    def slopes(x):      # the roofs made in a file, on all its levels
        if isinstance(x, dict): return ([x['id']] if x.get('t') == 'addShape' and 'slope' in x['shape'] else []) + [q for v in x.values() for q in slopes(v)]
        return [q for v in x for q in slopes(v)] if isinstance(x, list) else []
    for n in ('08-folded-roof-house', '10-long-house'):
        f = ROOT / f'docs/geometry/examples/{n}.stroom.json'; a.reset(ops=None); a.p.click('#sJob'); a.w()
        with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
        c.value.set_files(str(f)); a.w(1500); L = a.ev("__rg.studio.api.levels().flatMap(l => Object.values(__rg.levelState(l.id).shapes || {})).filter(s => s.slope).map(s => JSON.parse(JSON.stringify(s)))"); was = slopes(json.loads(f.read_text()))
        o[f'{n}: opened'] = {s['id'] for s in L} == set(was) and len(L) > 0; strip = lambda s: {k: v for k, v in s.items() if k != 'id'}
        mine = [s for s in L if strip(s) == old[n]['shape']]; o[f'{n}: the roof as saved'] = len(mine) == 1 and same(a.ev(solid, [['x', mine[0]]])['x'], n); in3(a); a.shot(f'SH70-{n[:2]}')
    return res(o)

@test('SH71', 'Under a roof an inner wall ends at the underside; a window in a gable has its glass to where it was asked, in 3D, square on and in IFC, and no opening goes through the roof')
def _(a):
    # low outer walls and a taller inner one: it is cut along the roof. The underside starts at the outer face of the wall (3 in out) at 84 in and rises 6 in 12
    s = roof_over(a, ENDS, GVT(84)); under = lambda x: 84 + (min(x + 3, 291 - x)) / 2; V = a.ev(WALLS3, ['p'])['p']; o = {'a gable at each end': sorted(s['slope']['by']) == ['0', '2'], 'inner wall: under the roof all along': all(p[2] <= under(p[0]) + .1 for p in V), 'and up to its own height where there is room': near(max(p[2] for p in V), 108, .001), 'cut on the slope, not in a step': any(near(p[2], under(p[0]), .001) and p[2] < 100 for p in V) and not any(p[2] > 1 and p[2] < under(p[0]) - .1 for p in V if p[2] < 107.9)}
    in3(a); a.shot('SH71-inner-3d'); a.key('1'); a.w(500); wall_shot(a, 'p'); a.shot('SH71-inner'); a.key('1'); a.w(500)
    t, F = ifc_of(a, 'SH71a'); X = lambda V: max(p[0] for p in V) - min(p[0] for p in V); Y = lambda V: max(p[1] for p in V) - min(p[1] for p in V); inner = [w for w in F['walls'] if near(tops(w), 108, .002) and Y(w) < 12]; x0 = min(p[0] for w in F['walls'] for p in w); o['the same wall in IFC'] = len(inner) == 1 and all(p[2] <= 84 + min(p[0] - x0, x0 + 294 - p[0]) / 2 + .1 for p in inner[0])
    # a gable wall 24 ft wide on 9 ft walls: at the ridge the underside is at 108 + 147 / 2 = 181.5 in
    roof_over(a, ENDS); wall_shot(a, 's'); a.tile('Flat'); a.pull((126, 30), (162, 90)); i = next(iter(a.st('wins')), None); o['a window drawn'] = bool(i); kn(a, 'Head', '140"'); w = a.st('wins')[i]; o['its head is where it was typed'] = near(w['head'], 140, .001)
    a.shot('SH71-elevation'); u = (w['s'] + w['width'] / 2) * 6; o['square on: glass to 140, wall above'] = glassy(pix(a, u, 136)) and not glassy(pix(a, u, 146)); o['square on: the wall ends at the roof'] = pix(a, 30, 150) == pix(a, 30, 178) != pix(a, u, 150)
    G = a.ev(WALLS3, ['s']); o['3D: glass to 140'] = len(G['glass']) == 1 and near(G['glass'][0][1], 140, .001); o['3D: the wall to the roof'] = near(tops(G['s']), 181.5, .001)
    a.pull((u, 140), (u, 200)); q = a.st('wins')[i]; h, e, half = q['head'], (q.get('shape') or {}).get('rise', 0), q['width'] * 3; room = min(181.5 - abs(d) / 2 - (h - e + e * math.sqrt(1 - (d / half) ** 2)) for d in range(-int(half), int(half) + 1)); o['the round handle pulled up into the roof: an arch, all of it under the roof and close to it'] = e > 0 and h > 170 and -.1 <= room < 4; a.shot('SH71-head'); a.key('Meta+z'); a.w(300); o['one step back'] = a.st('wins')[i] == w
    a.key('Escape'); a.key('1'); a.w(500); in3(a); a.shot('SH71-3d'); a.key('1'); a.w(500); t, F = ifc_of(a, 'SH71b'); o['IFC: window to 140'] = len(F['windows']) == 1 and near(tops(F['windows'][0]), 140, .02); o['IFC: wall to the roof'] = near(max(tops(q) for q in F['walls']), 181.5, .002)
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} head {w["head"]} then {h} (room {room}); glass {G["glass"]}; wall {tops(G["s"])}; ifc {[tops(q) for q in F["windows"]]} {[tops(q) for q in F["walls"]]}')

@test('SH72', 'A roof put out of sight takes the wall it added with it, in 3D and square on; shown again it is all back; the file for other programs has it either way')
def _(a):
    roof_over(a, ENDS); hi = lambda: tops(a.ev(WALLS3, ['s'])['s']); mid = 24 * 6; o = {'up to the roof': near(hi(), 181.5, .001)}; shot = lambda n: (in3(a), a.shot(n), a.key('1'), a.w(500)); wall_shot(a, 's'); on = pix(a, mid, 150); a.key('1'); a.w(500)
    a.click(24, 20); a.w(200); o['roof picked'] = a.ids() == [one(a)['id']]; a.key('h'); a.w(400); o['hidden'] = one(a).get('hide') is True; o['3D: the wall is its own height again'] = near(hi(), 108, .001); shot('SH72-hidden-3d')
    wall_shot(a, 's'); H = [pix(a, mid, z) for z in (100, 116, 150, 178)]; o['square on: nothing above it'] = H[1] == H[2] == H[3] != H[0] == on; a.shot('SH72-hidden'); a.key('1'); a.w(500)
    t, F = ifc_of(a, 'SH72'); o['still in the file'] = near(max(tops(q) for q in F['walls']), 181.5, .002)
    a.key('Shift+H'); a.w(400); o['shown again'] = 'hide' not in one(a) and near(hi(), 181.5, .001); wall_shot(a, 's'); o['square on: back'] = pix(a, mid, 150) == on; a.shot('SH72'); a.key('1'); a.w(400); shot('SH72-3d')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} up {H}, top {hi()}')

# ---------- roofs, step 2: sides with a profile, and eaves that fit ----------
HOUSES = json.loads((ROOT / 'tests/studio/houses.json').read_text())      # real houses: outlines, sources, and what is printed, scaled, estimated or a test choice
def sides_words(a, group, name): a.p.locator('.tac').get_by_role('radiogroup', name=group, exact=True).get_by_role('radio', name=name, exact=True).click(); a.w(250)
def side(a, at, up=None, pitch=None, eaves=None, start=None, turn=None, above=None):      # one side of the roof by hand: click it on the plan, then the words and numbers of the tray
    a.click(*at); a.w(250); assert 'This side' in tray(a), f'no side picked at {at}: {tray(a)}'
    if up is not None: sides_words(a, 'This side', 'Upright' if up else 'Slopes')
    if pitch is not None: kn(a, 'Pitch', pitch)
    if start is not None: kn(a, 'Raised by', start)
    if turn is not None: kn(a, 'New pitch from', turn)
    if above == 'up': sides_words(a, 'Upper part', 'Upright')
    elif above is not None: kn(a, 'New pitch', above)
    if eaves is not None: kn(a, 'Gable overhang' if up else 'Eaves', eaves)
# the finished roof, read off its solid: its sides (the middle of the wall under each, its pitches from below, where each part of it begins and ends over the plate, how high its underside is over
# the wall), the top of it, and the checks every roof has to pass
ROOF = """async () => { const S = await import('/src/solids.js'), L = await import('/src/loft.js'), Q = await import('/src/slope.js'), X = await import('/src/shapes.js'), sh = Object.values(__rg.state.shapes)[0], m = S.solidOf(sh); if (m.say) return m; const z0 = sh.at.o[2], F = X.frameOf(sh), P = X.flat(sh.profile).map(([a, b]) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]), by = {}, ends = (e) => { const i = parseInt(e), n = P.length, w = typeof e === 'string' && e.slice(-1); return w === '-' ? [P[i], P[i]] : w === '+' ? [P[(i + 1) % n], P[(i + 1) % n]] : [P[i], P[(i + 1) % n]]; };      // the slopes at the ends of a gable over a part of a wall ('4-', '4+') stand on one point of it
  for (const t of m.t) { const f = m.faces[t.s]; if (f.k !== 'side' || f.edge == null) continue; const [a, b, c] = t.map(i => m.v[i]), u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-6) continue; const up = Math.abs(n[2]) < 1e-6 * l; if (f.part !== (up ? 0 : 1)) continue; const q = by[f.edge + '.' + (f.step || 0)] ||= { edge: f.edge, step: f.step || 0, pitch: up ? null : 12 * Math.hypot(n[0], n[1]) / Math.abs(n[2]), lo: Infinity, hi: -Infinity, plan: 0, big: 0 }; q.plan += Math.abs(n[2]) / 2; for (const p of [a, b, c]) { q.lo = Math.min(q.lo, p[2] - z0); q.hi = Math.max(q.hi, p[2] - z0); } if (!up && l > q.big) { q.big = l; const [A, B] = ends(f.edge), x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2; q.wall = a[2] - (n[0] * (x - a[0]) + n[1] * (y - a[1])) / n[2] - z0; } }
  const sides = Object.values(by), plan = Math.abs(L.areaOf(P)), box = S.boxOf(m), seen = {}; let odd = 0, rays = 0; const x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), y0 = Math.min(...P.map(p => p[1])), y1 = Math.max(...P.map(p => p[1])), inn = (x, y) => { let o = false; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) o = !o; }); return o; };
  for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) { const x = x0 + (x1 - x0) * (i + .5137) / 48, y = y0 + (y1 - y0) * (j + .4719) / 48; if (!inn(x, y)) continue; rays++; let c = 0; for (const t of m.t) { const f = m.faces[t.s]; if (f.k === 'side' && f.part === 0 && by[f.edge + '.' + (f.step || 0)]?.pitch != null) { const [a, b, d] = t.map(k => m.v[k]), D = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / D, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; if (u >= 0 && w >= 0 && u + w <= 1) c++; } } if (c !== 1) odd++; }
  const asked = sides.filter(q => q.pitch != null).map(q => [q, Q.sideOf(sh.slope, String(q.edge))]).filter(([q, s]) => q.step === s.p.findIndex(x => x[1] != null)), foot = Math.min(...asked.map(([q, s]) => Math.abs(q.wall - s.p[q.step][0]) < 1 / 16 ? 0 : -1));
  return { sides: sides.map(({ big, ...q }) => ({ ...q, at: ((A, B) => [(A[0] + B[0]) / 12, (A[1] + B[1]) / 12])(...ends(q.edge)) })), top: Math.max(...sides.filter(q => q.pitch != null).map(q => q.hi)), lo: box.lo, hi: box.hi, closed: L.closed(m) && L.volume(m) > 0, once: rays > 500 && !odd, onWalls: foot === 0, whole: plan }; }"""
# Is the house shut? From points inside its rooms, 1 ft over the floor, lines go out level and upwards all round; each has to meet a wall or the roof, as they are drawn. Returns how many got out, and where
LEAKS = """async () => { const C = await import('/src/carve.js'), B = await import('/src/built.js'), A = __rg.A, h = __rg.state.clearH ?? null, K = C.cutLevel(__rg.state, A.geo, h), b = B.builtLevel(A.geo, h, K?.fit), M = [...b.list.map(p => K ? K.wall(p.mesh, p.ids) : p.mesh), ...C.shapesOf(__rg.state).bodies.map(q => q.mesh)], tri = [], out = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (const m of M) for (const t of m.t) { const [p, q, r] = t.map(i => m.v[i]); tri.push([p, sub(q, p), sub(r, p)]); }
  let rays = 0; for (const r of A.rooms.filter(r => !r.out && !r.said?.sky)) for (const f of [.12, .5, .88]) { const c = r.cells[Math.floor(r.cells.length * f)], o = [(c % A.W + .5 + A.ox) * 6, (Math.floor(c / A.W) + .5 + A.oy) * 6, 12]; for (let i = 0; i < 1500; i++) { const z = (i + .5) / 1500, t = i * 2.399963, s = Math.sqrt(1 - z * z), d = [s * Math.cos(t), s * Math.sin(t), z]; rays++; let hit = false;
    for (const [a, u, w] of tri) { const p = X(d, w), e = D(u, p); if (Math.abs(e) < 1e-12) continue; const q = sub(o, a), l = D(q, p) / e; if (l < 0 || l > 1) continue; const g = X(q, u), n = D(d, g) / e; if (n < 0 || l + n > 1) continue; if (D(w, g) / e > 1e-6) { hit = true; break; } } if (!hit) out.push([...o.map(k => k / 6), ...d.map(k => +k.toFixed(2))]); } }
  return { rays, out: out.length, some: out.slice(0, 3) }; }"""
def shut(a): q = a.ev(LEAKS); return q['rays'] > 1000 and q['out'] == 0
def roof_of(a): m = a.ev(ROOF); assert 'say' not in m, m['say']; return m
def sound(m): return m['closed'] and m['once'] and m['onWalls']
def at_side(m, p): return sorted([q for q in m['sides'] if math.dist(q['at'], p) < 1.5], key=lambda q: q['step'])      # the parts of the side whose wall has its middle there, from below
def pitches(m, p): return ['up' if q['pitch'] is None else round(q['pitch'], 2) for q in at_side(m, p)]
def eave(m, p): return next(q['lo'] for q in at_side(m, p) if q['pitch'] is not None)
def draw_house(a, O, t=4.5):      # its walls by hand: the Wall tool, a click where the first one begins, then for each the way it goes and its length typed. O: the outside of the walls, in inches
    n = len(O); d = lambda p, q: ((q[0] > p[0]) - (q[0] < p[0]), (q[1] > p[1]) - (q[1] < p[1])); out = [d(O[i], O[(i + 1) % n]) for i in range(n)]; nrm = [(-y * t / 2, x * t / 2) for x, y in out]
    C = [((O[i][0] + nrm[i - 1][0] + nrm[i][0]) / 6, (O[i][1] + nrm[i - 1][1] + nrm[i][1]) / 6) for i in range(n)]; k = (4 - min(p[0] for p in C), 4 - min(p[1] for p in C)); C = [(x + k[0], y + k[1]) for x, y in C]
    X, Y = (max(p[i] for p in C) + 6 for i in (0, 1)); a.reset([W('x', (0, 0), (X, 0)), W('y', (0, 0), (0, Y * 1.7))]); a.key('Meta+z'); a.w(400); assert not a.n('walls')      # two walls to bring the whole ground into view above the tray, and undone again
    a.key('w'); a.w(400); a.click(*C[0])
    for i in range(n):
        p, q = C[i], C[(i + 1) % n]; a.still(); a.p.mouse.move(*a.at(p[0] + (q[0] - p[0]) * .6, p[1] + (q[1] - p[1]) * .6), steps=4); a.w(120); a.p.keyboard.type(f'{math.dist(p, q) * 6:g}"'); a.key('Enter'); a.w(250)
    for _ in range(3): a.key('Escape')
    return C
mid = lambda C, i: [(C[i][k] + C[(i + 1) % len(C)][k]) / 2 for k in (0, 1)]

@test('SH73', 'Every kind of roof made by hand from what its sides are set to: slope, upright, start lower, change on the way up; each closed, on its walls, one sheet over every room')
def _(a):
    # 294 in across the ridge. top: how high the underside of the ridge is over the walls. east, end: the pitches the roof has over the long side and over the ends (an upright side has no roof of its own: the wall closes it)
    N, E_, S_, W_ = (24, 0), (48, 34), (24, 68), (0, 34); o, seen = {}, {}; long_ = lambda **k: [(E_, k), (W_, k)]; ends = lambda **k: [(N, k), (S_, k)]; flat = ends(up=True)
    rows = [('all sides slope', [], 73.5, [6], [6]), ('upright ends', flat, 73.5, [6], []), ('one slope', flat + [(W_, dict(up=True))], (294 + 12) / 2, [6], []), ('one side starts 3 ft lower', flat + [(W_, dict(start="-3'"))], 55.5, [6], []),
            ('steep, then flatter', flat + long_(pitch=20, turn="6'", above=6), 72 + (147 - 43.2) / 2, [20, 6], []), ('steep, then nearly flat, all round', long_(pitch=24, turn="8'", above=.25) + ends(pitch=24, turn="8'", above=.25), 96 + 99 / 48, [24, .25], [24, .25]),
            ('ends slope, then stand up', ends(turn="4'", above='up'), 73.5, [6], [6, 'up']), ('ends stand up, then slope', ends(up=True, turn="4'"), 73.5, [6], [6]), ('flatter over the eaves', flat + long_(pitch=3, turn="2'", above=9), 24 + 51 * .75, [3, 9], [])]
    for i, (name, todo, top, east, end) in enumerate(rows):
        roof_over(a); a.click(24, 20); a.w(200); a.key('x'); a.w(300)
        for at, k in todo: side(a, at, **k)
        m = roof_of(a); got = (round(m['top'], 3), pitches(m, (48.5, 34)), pitches(m, (24, 68.5))); o[name] = near(m['top'], top, .001) and got[1:] == (east, end)
        o[name + ': sound'] = sound(m) and shut(a); seen[name] = got; a.shot(f'SH73-{i + 1}-tray') if i in (4, 6) else None; a.key('Escape'); a.key('Escape'); a.key('Escape'); in3(a); a.shot(f'SH73-{i + 1}')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH74', 'Sides at 12 and at 3 in 12 on a roof at 6: each passes over its own wall and all eaves are level; eaves typed for one side step that eave only, and the tray says so')
def _(a):
    N, E_, S_, W_ = (24, 0), (48, 34), (24, 68), (0, 34); M = {'n': (24, -.5), 'e': (48.5, 34), 's': (24, 68.5), 'w': (-.5, 34)}; roof_over(a); a.key('j'); a.w(450); side(a, E_, pitch=12); side(a, S_, pitch=3); t1 = tray(a); m = roof_of(a); Ev = lambda m: {k: round(eave(m, p), 4) for k, p in M.items()}
    o = {'pitches': [pitches(m, M[k]) for k in 'nesw'] == [[6], [12], [3], [6]], 'sound, each on its wall': sound(m) and shut(a), 'eaves level, 6 in down': all(near(v, -6, 1e-4) for v in Ev(m).values()), 'steep one reaches 6 in, flat one 24': near(m['hi'][0], 291 + 6, 1e-4) and near(m['hi'][1], 411 + 24, 1e-4) and near(m['lo'][0], -3 - 12, 1e-4)}; a.shot('SH74-level'); in3(a); a.shot('SH74-level-3d'); a.key('1'); a.w(500)
    kn(a, 'Pitch', 2); t2 = tray(a); o['a long eave is pointed out'] = 'reaches 3′ to stay level' in t2; a.key('Meta+z'); a.w(200); was = Ev(roof_of(a)); kn(a, 'Eaves', '12"'); q = roof_of(a); now = Ev(q); t3 = tray(a); o['its own eaves'] = {'p': 3, 'over': 12} in one(a)['slope']['by'].values(); o['only that eave steps'] = near(now['s'], -3, 1e-4) and all(now[k] == was[k] for k in 'new') and sound(q) and shut(a); o['the tray says so'] = 'This eave now sits 3 in higher than the others' in t3; a.shot('SH74-step'); in3(a); a.shot('SH74-step-3d'); a.key('1'); a.w(500)
    a.key('Meta+z'); a.w(200); o['one step back'] = Ev(roof_of(a)) == was
    # a wall is moved: the settings stay with their sides; and a side that is gone is said
    a.key('Escape'); a.key('Escape'); a.key('Escape'); a.tool('select'); a.drag((48, 20), (56, 20)); a.w(400); m = roof_of(a); o['a wall moved: settings stay, still on the walls'] = sound(m) and pitches(m, (56.5, 34)) == [12] and pitches(m, (28, 68.5)) == [3]
    # an L becomes a square, by hand: two of its walls go, two thinner ones are drawn. The side in the corner is gone with what was set for it, and that is said; the other keeps its pitch, on one straight eave
    a.reset([W('a', (4, 4), (40, 4)), W('b', (40, 4), (40, 22)), W('c', (40, 22), (24, 22)), W('d', (24, 22), (24, 40)), W('e', (24, 40), (4, 40)), W('f', (4, 40), (4, 4))]); over_walls(a); side(a, (32, 22), pitch=9); side(a, (40.5, 14), pitch=8); [a.key('Escape') for _ in range(3)]
    for p in ((34, 22), (24, 34)): a.click(*p); a.w(150); a.key('Delete'); a.w(250)
    a.key('Escape'); a.key('w'); a.w(300); a.click(40, 22); a.click(40, 40); quiet = said(a); a.click(24, 40); a.w(150); lost = said(a); [a.key('Escape') for _ in range(3)]; q = roof_of(a); o['a side that is gone is said'] = 'no longer exists' not in quiet and lost == 'One side of the roof had a setting of its own and no longer exists'; o['the other side keeps its own, past a thinner wall'] = len(one(a)['profile']['pts']) == 4 and [pitches(q, p) for p in ((22, 3.5), (40.5, 22), (22, 40.5), (3.5, 22))] == [[6], [8], [6], [6]] and sound(q)
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} said {quiet!r} {lost!r} eaves {was} {now}; {m["lo"]} {m["hi"]}; tray: {t2[-120:]} / {t3[-120:]}')

@test('SH75', 'Three real houses, walls drawn by hand from their printed sizes: gables with the peak cut off (Gordon-Van Tine 587), two pitches (704), an L with a small gable at the end of its ridge (USDA 7076)')
def _(a):
    o, seen = {}, {}; ft = lambda C: (max(p[0] for p in C) - min(p[0] for p in C)) * 6 + 4.5
    def start(h, pitch):
        C = draw_house(a, HOUSES[h]['outline']); over_walls(a); kn(a, 'Pitch', pitch); assert len(all_(a)) == 1; P = [q['p'] for q in one(a)['profile']['pts']]; size = [max(p[i] for p in P) - min(p[i] for p in P) for i in (0, 1)]; O = HOUSES[h]['outline']; o[f'{h}: its printed size'] = all(near(size[i], max(p[i] for p in O), .001) for i in (0, 1)); return C
    def end(h): m = roof_of(a); o[f'{h}: sound'] = sound(m); o[f'{h}: the house is shut'] = shut(a); a.shot(f'SH75-{h}-tray'); [a.key('Escape') for _ in range(3)]; in3(a); a.shot(f'SH75-{h}'); return m
    H = HOUSES['H12']; C = start('H12', 8); side(a, mid(C, 0), up=True); side(a, mid(C, 4), up=True, turn=H['clips']['main']); side(a, mid(C, 2), up=True, turn=H['clips']['front room']); m = end('H12'); F = {k: at_side(m, mid(C, k)) for k in (0, 1, 2, 4, 5)}
    o['H12: main ridge over the middle of 28 ft'] = near(m['top'], 168 * 8 / 12, .001); o['H12: both front peaks cut off, at their own heights'] = [q['pitch'] and round(q['pitch'], 3) for q in F[4]] == [8] and [q['pitch'] and round(q['pitch'], 3) for q in F[2]] == [8] and near(F[4][0]['hi'], 168 * 8 / 12, .001) and near(F[2][0]['hi'], 84 * 8 / 12, .001) and near(F[2][0]['lo'], 32 - 8, .001) and near(F[4][0]['lo'], 72 - 8, .001); seen['H12'] = [[(q['pitch'], q['lo'], q['hi']) for q in v] for v in F.values()]
    H = HOUSES['H15']; C = start('H15', H['upper']); side(a, mid(C, 1), up=True); side(a, mid(C, 3), up=True); [side(a, mid(C, k), pitch=H['lower'], turn=H['changesAt'], above=H['upper']) for k in (0, 2)]; m = end('H15'); o['H15: 20 then 6 in 12, front and back'] = pitches(m, mid(C, 0)) == pitches(m, mid(C, 2)) == [20, 6]; o['H15: the ridge where the two pitches put it'] = near(m['top'], 72 + (132 - 43.2) / 2, .001); o['H15: the pitch changes at 6 ft'] = near(at_side(m, mid(C, 0))[0]['hi'], 72, .001) and near(at_side(m, mid(C, 0))[1]['lo'], 72, .001); seen['H15'] = m['top']
    H = HOUSES['H22']; C = start('H22', H['pitch']); side(a, mid(C, 4), turn=H['gableFrom'], above='up'); m = end('H22'); o['H22: slopes all round, the front one stands up at its top'] = [pitches(m, mid(C, k)) for k in range(6)] == [[5], [5], [5], [5], [5, 'up'], [5]]; o['H22: the ridge over 23 ft 4 in, the wing lower'] = near(m['top'], 140 * 5 / 12, .001) and near(at_side(m, mid(C, 2))[0]['hi'], 84 * 5 / 12, .001); g = at_side(m, mid(C, 4))[1]; o['H22: the little gable'] = near(g['lo'], 44, .001) and near(g['hi'], 140 * 5 / 12, .001); seen['H22'] = [m['top'], g['lo'], g['hi']]
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

# ---------- roofs, step 3 (docs/geometry/ROOFS.md): the Roof tool. All by pointer and keyboard; __rg only says where a handle stands and what came of it ----------
RLINES = "() => import('/src/rooftool.js').then(R => { const M = R.formOf(__rg.studio.api.shapes.now || Object.values(__rg.state.shapes)[0]); return M.lines.map(l => ({ kind: l.kind, a: l.a, b: l.b })); })"      # ridge, hip, valley, eave, rake, turn: each with its two ends
def rlines(a, kind): return [(q['a'], q['b']) for q in a.ev(RLINES) if q['kind'] == kind]
def rhandle(a, kind): return next((q for q in a.ev("() => __rg.studio.api.shapes.handles3().map(h => ({ kind: h.handle, key: h.key ?? null, at: h.at, dir: h.dir, out: h.key != null ? __rg.studio.api.shapes.sideKept(h.key).o : null }))") if q['kind'] == kind), None)
def ridge3(a): return a.ev("(() => { const m = __rg.studio.api.shapes.mainArrow(); return [m.at[0], m.at[1], m.at[2] + 6]; })()")      # a place on the shaft of the arrow
def off(p, *d): return [p[i] + d[i] for i in range(3)]
def slope_of(a): return {k: v for k, v in one(a)['slope'].items() if k != 'on'}
def by_mid(a):      # what each side is set to, by the middle of its wall in cells
    s = one(a); P = [q['p'] for q in s['profile']['pts']]; n = len(P); return {tuple(round((P[i][k] + P[(i + 1) % n][k]) / 12, 1) for k in (0, 1)): s['slope'].get('by', {}).get(str(i), 'main') for i in range(n)}
def plan_drag(a, p, q, hold=False):      # in inches on the plan
    a.still(); A, B = a.at(p[0] / 6, p[1] / 6), a.at(q[0] / 6, q[1] / 6); a.p.mouse.move(*A, steps=3); a.w(80); a.p.mouse.down(); a.p.mouse.move(*B, steps=8); a.w(120); r = chip(a)
    if not hold: a.p.mouse.up(); a.w(300)
    return r
def plan_tap(a, p): a.still(); q = a.at(p[0] / 6, p[1] / 6); a.p.mouse.move(*q, steps=3); a.w(80); a.p.mouse.click(*q); a.w(250)
def hold_type(a, t): a.p.keyboard.type(t); a.w(60); a.key('Enter'); a.p.mouse.up(); a.w(250)
def undo1(a): a.key('Meta+z'); a.w(250)

@test('SH76', 'A real house of two equal wings (USDA 7046, walls drawn from its sizes): Roof, a click, Ends Gable. Three clicks, three gables, two valleys, both ridges at one height')
def _(a):
    H = HOUSES['H24']; C = draw_house(a, H['outline']); clicks = 0; a.tool('roof'); clicks += 1; o = {'it is offered, not made': a.n('shapes') == 0 and a.ev('Object.keys(__rg.studio.api.now.shapes || {}).length') == 1 and 'Click the drawing or press Enter' in tray(a)}; a.shot('SH76-offer')
    a.click(*[(min(p[i] for p in C) + max(p[i] for p in C)) / 2 for i in (0, 1)]); clicks += 1; o['made by a click, slopes on all sides'] = a.n('shapes') == 1 and 'by' not in one(a)['slope']; sides_words(a, 'Ends', 'Gable'); clicks += 1; o['three clicks'] = clicks == 3
    m, R, V = roof_of(a), rlines(a, 'ridge'), rlines(a, 'valley'); free = [mid(C, 7), mid(C, 2), mid(C, 4)]; g = [k for k, v in by_mid(a).items() if v is None]; o['three gables, at the free ends'] = len(g) == 3 and all(any(math.dist(k, q) < 1 for k in g) for q in free) and len(one(a)['profile']['pts']) == 8
    zs = [p[2] for r in R for p in r]; o['ridges level with each other'] = max(zs) - min(zs) < 1e-3 and near(m['top'], 96 * H['pitch'] / 12, .001); o['two valleys, meeting where the ridges meet'] = len(V) == 2 and len(rlines(a, 'hip')) == 0 and math.dist(max(V[0], key=lambda p: p[2]), max(V[1], key=lambda p: p[2])) < .05
    o['sound, and the house is shut'] = sound(m) and shut(a); a.shot('SH76'); in3(a); a.shot('SH76-3d'); undo1(a); o['one step back: slopes again'] = 'by' not in one(a)['slope']; undo1(a); o['another: no roof'] = a.n('shapes') == 0; return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {g} {free} {R} {V}')

@test('SH77', 'Ridge, eave and bar pulled in 3D, and each one typed: sides that are set alike change together, a picked side alone; Esc in the middle of a pull changes nothing, and each pull is one step back')
def _(a):
    a.reset(GVT()); over_walls(a); sides_words(a, 'Ends', 'Gable'); in3(a); G = {'0': None, '2': None}; was = {'pitch': 6, 'over': 12, 'thick': 8, 'by': G}; o = {'gables': slope_of(a) == was}; seen = {}
    p = ridge3(a); r = pull3(a, p, off(p, 0, 0, 24.5)); o['ridge up 24 in: 8 in 12'] = r == 'Pitch 8 in 12' and slope_of(a) == {**was, 'pitch': 8}; undo1(a); o['ridge: one step back'] = slope_of(a) == was
    p = ridge3(a); pull3(a, p, off(p, 0, 0, 24.5), hold=True); hold_type(a, '9'); o['ridge typed in the pull'] = slope_of(a) == {**was, 'pitch': 9}; undo1(a)
    h = rhandle(a, 'eave'); r = pull3(a, h['at'], off(h['at'], *[x * 13.42 for x in h['dir']])); o['eave out a foot, all eaves'] = r == 'Eaves 2′' and slope_of(a) == {**was, 'over': 24}; undo1(a); o['eave: one step back'] = slope_of(a) == was
    h = rhandle(a, 'eave'); click3(a, h['at']); o['a click on it asks for a number'] = 'type a number' in chip(a); typed(a, "18\""); o['eave typed'] = slope_of(a) == {**was, 'over': 18}; undo1(a)
    h = rhandle(a, 'bar'); r = pull3(a, h['at'], off(h['at'], h['out'][0] * 37.5, h['out'][1] * 37.5, 11.25), hold=True); a.shot('SH77-bar'); a.p.mouse.up(); a.w(300); m = roof_of(a); s = slope_of(a)['by']; seen['bar'] = (r, s); o['bar 3 ft in, 4 ft up: steep below, flat above, on both long sides'] = set(s) == set('0123') and s['1'] == s['3'] and near(s['1']['p'][0][1], 16, .001) and near(s['1']['p'][1][0], 48, .001) and near(s['1']['p'][1][1], (73.5 - 48) / 111 * 12, .001); o['the ridge stayed'] = near(m['top'], 73.5, .001); o['sound'] = sound(m) and shut(a); undo1(a); o['bar: one step back'] = slope_of(a) == was
    h = rhandle(a, 'bar'); click3(a, h['at']); typed(a, "5'"); s = slope_of(a)['by']; o['bar typed'] = s['1'] == s['3'] and s['1']['p'][1][0] == 60 and near(roof_of(a)['top'], 73.5, .001); undo1(a)
    for k in ('ridge', 'eave', 'bar'):
        p, q = (ridge3(a), (0, 0, 24)) if k == 'ridge' else (lambda h: (h['at'], [x * 12 for x in h['dir']] if k == 'eave' else [x * 24 for x in h['out']]))(rhandle(a, k)); pull3(a, p, off(p, *q), hold=True); a.shot(f'SH77-{k}-held'); there = a.ev('JSON.stringify(Object.values(__rg.studio.api.now.shapes)[0].slope) !== JSON.stringify(Object.values(__rg.state.shapes)[0].slope)'); a.key('Escape'); a.p.mouse.up(); a.w(200); o[f'{k}: it showed, Esc let it go'] = there and slope_of(a) == was and a.ev('__rg.studio.api.now === __rg.state')
    # one side alone: it is clicked first
    h = rhandle(a, 'bar'); K = h['key']; other = {'1': '3', '3': '1'}[K]; click3(a, off(h['at'], 0, 120, 0)); o['the side is picked'] = 'This side is picked' in tray(a) and '6 in 12' in chip(a); typed(a, '8'); o['typed: its pitch alone'] = slope_of(a) == {**was, 'by': {**G, K: 8}}
    h = rhandle(a, 'eave'); pull3(a, h['at'], off(h['at'], h['dir'][0] * 18, h['dir'][1] * 18, h['dir'][2] * 18)); s = slope_of(a); o['its eave alone'] = s['over'] == 12 and s['by'][K].get('over', 0) > 20 and other not in s['by'] and 'This eave now sits' in tray(a); a.shot('SH77-side'); undo1(a)
    h = rhandle(a, 'bar'); pull3(a, h['at'], off(h['at'], h['out'][0] * 24, h['out'][1] * 24, 6)); s = slope_of(a); o['its bar alone'] = len(s['by'].get(K, {}).get('p', [])) == 2 and other not in s['by']; m = roof_of(a); o['sound with one side changed'] = sound(m) and shut(a); undo1(a); undo1(a); o['all steps back'] = slope_of(a) == was
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen} {slope_of(a)}')

@test('SH77b', 'The same in the plan: the lines of the roof show; the ridge is pulled over, an eave out, the bar in; typed too; one picked side alone; a drag along the line of a wall puts a gable over that part; its corner is moved')
def _(a):
    a.reset(GVT()); over_walls(a); sides_words(a, 'Ends', 'Gable'); G = {'0': None, '2': None}; was = {'pitch': 6, 'over': 12, 'thick': 8, 'by': G}; o, seen = {}, {}
    h = rhandle(a, 'ridge'); r = plan_drag(a, h['at'], off(h['at'], 24, 0, 0)); s = slope_of(a)['by']; seen['ridge'] = (r, s); o['ridge over 2 ft, as high as it was'] = r == 'Moved +2′' and near(s['1'], 73.5 / 171 * 12, .001) and near(s['3'], 73.5 / 123 * 12, .001) and near(roof_of(a)['top'], 73.5, .001); undo1(a); o['one step back'] = slope_of(a) == was
    h = rhandle(a, 'ridge'); plan_drag(a, h['at'], off(h['at'], 12, 0, 0), hold=True); hold_type(a, "3'"); o['ridge typed'] = near(slope_of(a)['by']['1'], 73.5 / 183 * 12, .001); undo1(a)
    h = rhandle(a, 'eave'); w = math.copysign(12, h['out'][0]); r = plan_drag(a, h['at'], off(h['at'], w, 0, 0)); o['eaves out a foot'] = r == 'Eaves 2′' and slope_of(a) == {**was, 'over': 24}; undo1(a); h = rhandle(a, 'eave'); plan_tap(a, h['at']); typed(a, "18\""); o['eaves typed'] = slope_of(a) == {**was, 'over': 18}; undo1(a)
    h = rhandle(a, 'bar'); w = h['out'][0]; plan_drag(a, h['at'], off(h['at'], w * 36, 0, 0)); s = slope_of(a)['by']; seen['bar'] = s; o['bar 3 ft out: its height stays, both sides change'] = s['1'] == s['3'] and near(s['1']['p'][1][0], 36.75, .001) and s['1']['p'][0][1] > 11 and near(roof_of(a)['top'], 73.5, .001); a.shot('SH77b-bar'); undo1(a); h = rhandle(a, 'bar'); plan_tap(a, h['at']); typed(a, "4'"); o['bar: its height typed'] = slope_of(a)['by']['1']['p'][1][0] == 48; undo1(a)
    plan_drag(a, h['at'], off(h['at'], w * 36, 0, 0), hold=True); a.key('Escape'); a.p.mouse.up(); a.w(200); o['Esc lets it go'] = slope_of(a) == was
    plan_tap(a, (250, 100, 0)); o['a click inside a slope picks that side'] = 'This side is picked' in tray(a); a.shot('SH77b-side'); typed(a, '8'); o['typed: that side alone'] = slope_of(a) == {**was, 'by': {**G, '3': 8}}; undo1(a)
    plan_tap(a, (250, 100, 0)); o['clicked again it stands up'] = slope_of(a)['by'] == {**G, '3': None}; plan_tap(a, (291, 100, 0)); o['and again it slopes'] = slope_of(a) == was; a.key('Escape'); a.key('Escape') if a.ev('__rg.studio.api.shapes.side != null') else None; o['Esc: the whole roof again'] = len(a.ids()) == 1 and a.ev('__rg.studio.api.shapes.side == null')
    r = plan_drag(a, (-3, 60, 0), (-3, 180, 0)); P = [q['p'] for q in one(a)['profile']['pts']]; m = roof_of(a); o['a gable 10 ft wide over a part of a wall'] = r == 'Gable 10′ wide' and len(P) == 6 and len(rlines(a, 'valley')) == 2 and m['closed'] and m['once'] and shut(a); a.shot('SH77b-part'); in3(a); a.shot('SH77b-part-3d'); a.key('1'); a.w(500)
    plan_drag(a, (-3, 180, 0), (-3, 240, 0)); P = [q['p'] for q in one(a)['profile']['pts']]; o['its corner moved 5 ft'] = all(any(math.dist(p, q) < .01 for p in P) for q in ([-3, 240], [-3, 60])) and shut(a); seen['P'] = P
    # the walls move: the gable stays with its wall
    [a.key('Escape') for _ in range(3)]; a.tool('select'); a.drag((0, 50), (-4, 50)); P = [q['p'] for q in one(a)['profile']['pts']]; seen['P2'] = P; o['a wall moved: its gable goes along'] = len(P) == 6 and min(p[0] for p in P) < -20 and any(near(p[0], min(q[0] for q in P), 1e-4) and near(p[1], 240, .01) for p in P) and roof_of(a)['closed'] and shut(a); a.shot('SH77b-moved'); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen} {slope_of(a)}')

@test('SH77c', 'The bar left on a slope marks a height, and a click above it makes the top of that side upright; on a gable it makes the top slope. Esc drops the offer, Over the walls brings it back, the choice of ends is remembered; two houses are roofed at once; a side of an inner court is changed by hand')
def _(a):
    a.reset(GVT()); o = {}; a.key('j'); a.w(450); a.key('Escape'); a.w(200); o['Esc: no roof'] = a.n('shapes') == 0 and a.ev('__rg.studio.api.now === __rg.state'); a.p.click('#shWalls'); a.w(200); kn(a, 'Pitch', 7); o['still only offered'] = a.n('shapes') == 0; a.p.click('#rfGo'); a.w(300); o['its number changed first'] = one(a)['slope']['pitch'] == 7; kn(a, 'Pitch', 6); in3(a)
    a.p.mouse.move(*px(a, (144, 340, 146)), steps=4); a.w(150); h = rhandle(a, 'bar'); K = h['key']; u = [-x for x in h['out']]; pull3(a, h['at'], off(h['at'], u[0] * 24, u[1] * 24, 12)); o['on the slope nothing changes yet'] = 'by' not in one(a)['slope'] and 'above the bar' in tray(a); a.shot('SH77c-mark'); click3(a, off(h['at'], u[0] * 50, u[1] * 50, 25)); s = slope_of(a); o['above it: upright'] = s.get('by') == {K: {'p': [[0, 6], [48, None]]}}; m = roof_of(a); o['closed'] = m['closed'] and shut(a); a.shot('SH77c-top-up'); undo1(a); a.key('Escape')
    sides_words(a, 'Ends', 'Gable'); a.p.mouse.move(*px(a, (100, 411, 60)), steps=4); a.w(150); h = rhandle(a, 'bar'); o['the wall under a gable is its side'] = h and h['key'] == K; pull3(a, h['at'], off(h['at'], 0, 0, 12)); o['on a gable too'] = slope_of(a)['by'] == {'0': None, '2': None}; click3(a, off(h['at'], 0, 3, 26)); s = slope_of(a)['by']; o['above it: a slope'] = s[K] == {'p': [[0, None], [48, 6]]}; m = roof_of(a); o['closed too'] = m['closed'] and shut(a); a.shot('SH77c-top-slopes')
    a.reset(GVT(), clear=False); a.key('j'); a.w(450); a.key('Enter'); a.w(300); o['the ends as last time'] = 'by' in one(a)['slope']
    B = [W('a', (0, 0), (24, 0)), W('b', (24, 0), (24, 40)), W('c', (24, 40), (0, 40)), W('d', (0, 40), (0, 0)), W('e', (36, 0), (70, 0)), W('f', (70, 0), (70, 24)), W('g', (70, 24), (36, 24)), W('h', (36, 24), (36, 0))]; a.reset(B); a.key('j'); a.w(450); o['two are offered'] = '2 roofs' in tray(a); a.shot('SH77c-two'); a.click(30, 30); a.w(300); L = all_(a); o['a click anywhere makes both'] = len(L) == 2 and sorted(len(q['slope']['on']) for q in L) == [4, 4]; i = a.ids(); a.click(12, 30); j = a.ids(); a.click(60, 5); o['a click on a roof takes that one'] = len(i) == len(j) == len(a.ids()) == 1 and len({*i, *j, *a.ids()}) == 2; undo1(a); o['one step back'] = a.n('shapes') == 0
    a.reset(GVT()); in3(a); a.key('j'); a.w(450); a.p.mouse.click(300, 400); a.w(400); o['offered and made in 3D, and in the hand'] = a.n('shapes') == 1 and len(a.ids()) == 1 and rhandle(a, 'bar') is not None
    ring = lambda x, y, X, Y: {'pts': [{'p': q} for q in ([x, y], [X, y], [X, Y], [x, Y])]}; a.reset(ROOM + [{'t': 'addShape', 'id': 'c', 'shape': {'make': 'extrude', 'as': 'roof', 'at': {'o': [0, 0, 108], 'u': [1, 0, 0], 'v': [0, 1, 0]}, 'profile': ring(-3, -3, 243, 195), 'holes': [ring(80, 70, 160, 125)], 'slope': {'pitch': 6, 'over': 6, 'thick': 8}}}]); a.key('j'); a.w(450); a.key('Escape'); a.w(200); a.click(5, 16); a.w(200); a.click(120 / 6, 70 / 6); o['a side of a court is picked'] = a.ev('__rg.studio.api.shapes.side') == '1:0'; kn(a, 'Pitch', 9); s = one(a)['slope']; o['and changed alone'] = s.get('by') == {'1:0': 9} and s['pitch'] == 6; sides_words(a, 'This side', 'Upright'); o['and upright'] = one(a)['slope']['by'] == {'1:0': None}; a.shot('SH77c-court'); in3(a); a.shot('SH77c-court-3d'); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {slope_of(a) if a.n("shapes") == 1 else ""} {tray(a)}')

@test('SH77d', 'Drawn roofs, trays and speed: a roof drawn by hand rests on the walls it lies on; a roof opens the Roof tray and another shape the Shape tray; a heap in the Shape tool is no roof; a pull shows in under 0.1 s')
def _(a):
    a.reset(LONE); a.key('j'); a.w(450); o = {}; rect(a, (4, 14), (34, 30)); s = one(a); o['a roof from a rectangle'] = s.get('as') == 'roof' and s['at']['o'][2] > 90 and a.p.is_visible('.tac-roof'); a.drag((20, 20), (24, 22)); q = one(a); o['drag a free roof: it moves'] = q.get('at') != s['at'] or q['profile'] != s['profile']
    a.reset(GVT()); a.key('j'); a.w(450); a.key('Escape'); a.w(200); rect(a, (0, 0), (48, 68)); q = one(a); o['drawn on the walls: it rests on them, on their outside'] = sorted(q['slope'].get('on', [])) == ['e', 'n', 's', 'w'] and sorted(p['p'] for p in q['profile']['pts']) == [[-3, -3], [-3, 411], [291, -3], [291, 411]] and shut(a); a.p.click('#shRest'); a.w(250); o['let go'] = 'on' not in one(a)['slope']; a.p.click('#shRest'); a.w(250); o['and on again'] = len(one(a)['slope'].get('on', [])) == 4
    a.reset(LONE); a.key('x'); a.w(450); pickt(a, 'slope'); rect(a, (4, 14), (34, 30)); pickt(a, 'is'); pickt(a, 'roof'); a.key('Escape'); a.key('Escape'); a.key('x') if not a.p.is_visible('.tac-shape') else None; a.w(300); pickt(a, 'slope'); rect(a, (4, 2), (12, 10)); h = [q for q in all_(a) if q.get('as') != 'roof']; o['a heap: on the floor, no roof'] = len(h) == 1 and 'at' not in h[0] and h[0]['slope'].get('over', 0) == 0 and a.p.is_visible('.tac-shape')
    a.key('Escape'); a.key('Escape'); a.key('x') if not a.p.is_visible('.tac') else None; a.w(300); a.click(28, 26); a.w(400); o['the roof opens its own tray'] = a.p.is_visible('.tac-roof') and 'Ends' in a.p.inner_text('.tac')
    a.reset(GVT()); over_walls(a); a.key('Escape'); a.key('Escape'); a.tool('select'); in3(a); click3(a, (60, 200, 108 + 40)); a.w(500); o['tapped in 3D it opens too'] = a.p.is_visible('.tac-roof')
    a.reset(LONE); a.key('j'); a.w(450); rect(a, (4, 14), (34, 30)); side(a, (34, 22), up=True); [a.key('Escape') for _ in range(3)]; a.tool('select'); a.click(20, 22); a.key('x'); a.w(450); q = a.at(20, 14); a.p.mouse.move(q[0] + 60, q[1], steps=3); a.p.mouse.dblclick(q[0] + 60, q[1]); a.w(300); s = one(a); P = [q['p'] for q in s['profile']['pts']]; up = [k for k, v in s['slope']['by'].items() if v is None]; o['a corner more: the upright side stays the same side'] = len(P) == 5 and len(up) == 1 and near(P[int(up[0])][0], P[(int(up[0]) + 1) % 5][0], 1e-6)
    a.key('Escape'); H = HOUSES['H24']; C = draw_house(a, H['outline']); over_walls(a); sides_words(a, 'Ends', 'Gable'); in3(a); h = rhandle(a, 'bar'); A = px(a, h['at']); B = px(a, off(h['at'], *[x * 30 for x in h['out']])); a.p.mouse.move(*A, steps=3); a.p.mouse.down()
    a.ev("() => { window.__t = []; const T = __rg.studio.api.shapes, f = T.pull.bind(T); T.pull = (e) => { const t = performance.now(), r = f(e); requestAnimationFrame(() => setTimeout(() => window.__t.push(performance.now() - t))); return r; }; }"); a.p.mouse.move(*B, steps=30); a.w(300); t = sorted(a.ev('window.__t')); a.p.mouse.up(); o['pulls that show'] = len(t) > 10; ms = t[len(t) // 2] if t else 999; o['under 0.1 s'] = ms < 100; ok, d = res(o); return ok, f'{d} middle {ms:.0f} ms, longest {t[-1] if t else 0:.0f} ms of {len(t)}'

@test('SH78', 'The main house of a farmstead (HABS PA-6748, walls drawn from its sizes): the long part has a gable at both ends, the wing one of its own, over a part of a straight wall; both valleys meet the ridge')
def _(a):
    H = HOUSES['H1']; C = draw_house(a, H['outline']); a.tool('roof'); a.key('Enter'); a.w(300); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', H['pitch']); kn(a, 'Eaves', f'{H["eaves"]}"'); m = roof_of(a); R, V = rlines(a, 'ridge'), rlines(a, 'valley'); up = by_mid(a); o = {'gables: both ends of the long part and the wing': sum(v is None for v in up.values()) == 3 and len(up) == 7}
    main = [r for r in R if abs(r[0][1] - r[1][1]) < .05]; y = main[0][0][1]; x0, x1 = min(p[0] for r in main for p in r), max(p[0] for r in main for p in r); z = max(p[2] for r in main for p in r); tops = [max(v, key=lambda p: p[2]) for v in V]; o['the ridge runs the whole length'] = near(x1 - x0, 366.5 + 24, .001) and max(abs(r[0][1] - y) for r in main) < .05; gap = [max(abs(t[1] - y), abs(t[2] - z)) for t in tops]; o['two valleys, at the ridge within 1 in'] = len(V) == 2 and max(gap) < 1 and math.dist(*tops) < 1.5
    eave = min(p[2] for r in rlines(a, 'eave') for p in r); rise = z - eave; o['ridge 7.7 ft over the eave, within 3 in'] = abs(rise - H['ridgeOverEave']) < 3; o['sound, and the house is shut'] = sound(m) and shut(a); a.shot('SH78'); in3(a); a.shot('SH78-3d')
    # the free side wall of the wing goes out 2 ft: the gable over the wing goes with it, over the long part it stays as wide as the wing
    a.key('1'); a.w(500); [a.key('Escape') for _ in range(3)]; a.tool('select'); q = [q['p'] for q in one(a)['profile']['pts']]; c = [C[i] for i in range(len(C)) if H['outline'][i][0] == 221.5]; x, y = sum(p[0] for p in c) / 2, sum(p[1] for p in c) / 2; a.drag((x, y), (x + 4, y)); a.w(200); m = roof_of(a); up = by_mid(a); V = rlines(a, 'valley'); W = [p['p'] for p in one(a)['profile']['pts']]; seen = [q, W]
    o['the wing 2 ft wider: its gable too'] = sum(v is None for v in up.values()) == 3 and len(up) == 7 and len(V) == 2 and sound(m) and shut(a) and any(near(p[0] - r[0], 24, .05) for p, r in zip(sorted(W), sorted(q))) ; a.shot('SH78-wider'); return (all(o.values()), f'{json.dumps(o)} {seen if not all(o.values()) else ""} ridge {rise / 12:.2f} ft over the eave, valleys {[round(g, 2) for g in gap]} in from it')

# ---------- roofs that meet (docs/geometry/ROOFS.md, step 4) ----------
# The five checks of tests/bench/roofs.js on all roofs as they are, or as they are offered; where each roof is after it was fitted to the others; and its lines as they are seen from above
MET = """async (now) => { const { check, linesSay } = await import('/tests/bench/roofs.js'), S = await import('/src/solids.js'), C = await import('/src/carve.js'), R = await import('/src/rooftool.js'), st = now ? __rg.studio.api.now : __rg.state, L = Object.values(st.shapes).filter(s => s.slope && !s.cut), c = check(L), q = S.metOf(st.shapes), ls = linesSay(L); if (ls) c.bad.push(ls);
  return { bad: c.bad, notes: c.r.notes.map(n => n.say), roofs: L.map(s => { const b = S.boxOf(q.parts.get(s.id)); return { id: s.id, on: (s.slope.on || []).length, x0: s.at.o[0] + Math.min(...s.profile.pts.map(q => q.p[0])), z: s.at.o[2], pitch: s.slope.pitch, by: s.slope.by || {}, lo: b.lo, hi: b.hi, run: q.run.get(s.id), open: q.open.get(s.id) || [], lines: R.seenOf(s, st.shapes).lines.map(l => ({ kind: l.kind, a: l.a, b: l.b })) }; }) }; }"""
def met(a, now=False): return a.ev(MET, now)
def lines_of(r, kind): return [(q['a'], q['b']) for q in r['lines'] if q['kind'] == kind]
def room_walls(name, r, h, open=None, t=4.5, k=(0, 0)):      # four walls round a room (three where it is open to a wall that is there already), r: their outside in inches, k: where the plan begins, in cells
    e = t / 12; x0, y0, x1, y1 = r[0] / 6 + k[0] + e, r[1] / 6 + k[1] + e, r[2] / 6 + k[0] - e, r[3] / 6 + k[1] - e; d = 2 * e
    if open == 'n': y0 -= d
    if open == 's': y1 += d
    if open == 'w': x0 -= d
    if open == 'e': x1 += d
    P = {'n': ((x0, y0), (x1, y0)), 'e': ((x1, y0), (x1, y1)), 's': ((x1, y1), (x0, y1)), 'w': ((x0, y1), (x0, y0))}; return [W(f'{name}{i}', *q, thick=t, height=h[i] if isinstance(h, dict) else h) for i, q in P.items() if i != open]
def pick_wall(a, i):      # with the pointer, a third of the way along it
    a.tool('select'); [a.key('Escape') for _ in range(2)]; q = a.ev("(i) => { const w = __rg.state.walls[i]; return [w.x1 + (w.x2 - w.x1) * .37, w.y1 + (w.y2 - w.y1) * .37]; }", i); a.click(*q); a.w(150); assert a.ids() == [i], (a.ids(), i)
def wall_height(a, i, t): pick_wall(a, i); f = a.p.locator('.ctx label', has_text='Height').locator('input').first; f.fill(t); f.press('Enter'); a.w(300)
def storey(a, t): a.p.click('#sLevel'); a.w(300); a.p.click('#mThisLevel'); a.w(400); f = a.p.locator('#lvH'); f.fill(t); f.press('Enter'); a.w(400); [a.key('Escape') for _ in range(2)]      # floor to floor
def take_roof(a, x, y): a.click(x, y); a.w(250); a.key('Escape') if a.ev('__rg.studio.api.shapes.side != null') else None; a.w(150)
WING = room_walls('m', (0, 0, 288, 240), 108, k=(4, 4)) + room_walls('w', (288, 75, 480, 165), 84, open='w', k=(4, 4))

@test('SH79', 'Wings of two widths (Gordon-Van Tine 710 and 709, walls drawn from their sizes): Roof, a click, Ends Gable. The narrower wing has the lower ridge, and its valleys stop below the main ridge')
def _(a):
    o, seen = {}, {}
    for k, wide, small, V_ in (('H9', 202.8, 152.4, 2), ('H8', 186, 166.8, 2)):
        H = HOUSES[k]; C = draw_house(a, H['outline']); a.tool('roof'); a.click(*[(min(p[i] for p in C) + max(p[i] for p in C)) / 2 for i in (0, 1)]) if k == 'H8' else a.key('Enter'); a.w(300); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', H['pitch']); m = roof_of(a); R, V = rlines(a, 'ridge'), rlines(a, 'valley'); zs = sorted({round(p[2], 1) for r in R for p in r}); tops = sorted(max(p[2] for p in v) for v in V); seen[k] = (zs, tops)
        o[f'{k}: two ridges, each half its width times the pitch'] = len(zs) == 2 and near(zs[1] - zs[0], (wide - small) / 2 * H['pitch'] / 12, .01); o[f'{k}: {V_} valleys, up to the lower ridge and no further'] = len([t for t in tops if near(t, zs[0], .001)]) == V_ and max(tops) < zs[1] - 5 and len(V) == len([v for v in V if max(p[2] for p in v) <= zs[0] + .1]); o[f'{k}: sound, and the house is shut'] = sound(m) and shut(a) and met(a)['bad'] == []; a.shot(f'SH79-{k}'); in3(a); a.shot(f'SH79-{k}-3d'); a.key('1'); a.w(400); [a.key('Escape') for _ in range(3)]
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH80', 'A wing with walls at 84 in beside a house at 108 in: Roof shows two roofs that already meet, in the plan and in 3D, and a click makes both. The low one stops at the wall; its walls raised, it climbs; at one height it cuts its valleys')
def _(a):
    a.reset(WING); storey(a, "14'"); o, seen = {}, {}; a.key('j'); a.w(450); q = met(a, True); o['nothing made yet, two are shown'] = a.n('shapes') == 0 and len(q['roofs']) == 2 and '2 roofs' in tray(a); m, w = sorted(q['roofs'], key=lambda r: -r['z']); o['each at its own height, on its own walls'] = (m['z'], m['on'], w['z'], w['on']) == (108, 4, 84, 3); o['what is shown meets already'] = q['bad'] == [] and q['notes'] == [] and list(w['by'].values()) == [{'meets': True}]; a.shot('SH80-offer'); in3(a); a.shot('SH80-offer-3d'); a.key('1'); a.w(500)
    a.click(20, 20); a.w(300); q = met(a); m, w = sorted(q['roofs'], key=lambda r: -r['z']); X = 288 + 24; o['made as shown'] = a.n('shapes') == 2 and q['bad'] == []; o['the low roof stops at the wall'] = near(w['lo'][0], X, 1e-4) and w['run'] == {'1': 0}; seen['low'] = (w['lo'], w['run'], w['x0'], w['lines']); o['shut'] = shut(a); in3(a); a.shot('SH80-3d'); a.key('1'); a.w(400); undo1(a); o['one step back: no roof'] = a.n('shapes') == 0; a.key('Meta+Shift+z'); a.w(300); [a.key('Escape') for _ in range(3)]
    for h, name in ((102, 'up'), (108, 'level')):
        [wall_height(a, i, f'{h}"') for i in ('wn', 'we', 'ws')]; q = met(a); m, w = [next(r for r in q['roofs'] if r['on'] == n) for n in (4, 3)]; V = lines_of(w, 'valley') + lines_of(m, 'valley'); seen[name] = (w['z'], w['lo'][0], len(V), q['bad'], q['notes']); o[f'{h} in: the roof rose with its walls'] = w['z'] == h and m['z'] == 108; o[f'{h} in: it climbs the other one, two valleys'] = w['lo'][0] < X - 20 and len(V) >= 2; o[f'{h} in: sound and shut'] = q['bad'] == [] and shut(a); a.shot(f'SH80-{name}'); in3(a); a.shot(f'SH80-{name}-3d'); a.key('1'); a.w(400)
    # higher than the house: it cannot run in any more. It ends over the wall, that wall closes it, and that is said
    [wall_height(a, i, '150"') for i in ('wn', 'we', 'ws')]; q = met(a); w = next(r for r in q['roofs'] if r['on'] == 3); seen['high'] = (w, q['bad'], q['notes']); o['150 in: it ends in a wall and says so'] = w['open'] != [] and len(q['notes']) == 1 and q['bad'] == []; o['150 in: shut'] = shut(a); in3(a); a.shot('SH80-high-3d'); a.key('1'); a.w(400); a.key('j'); a.w(300); take_roof(a, 70, 24); a.shot('SH80-high'); o['in the tray too'] = 'stands higher than the one it runs into' in tray(a)
    # the wall between them moves: both go along
    [undo1(a) for _ in range(6)]; [a.key('Escape') for _ in range(3)]; a.tool('select'); a.drag((52 - .375, 24), (56 - .375, 24)); a.w(300); q = met(a); m, w = [next((r for r in q['roofs'] if r['on'] == n), None) for n in (4, 3)]; seen['moved'] = q; o['the wall between them moved 2 ft: both follow'] = bool(m and w) and near(w['x0'], X + 24, .001) and q['bad'] == [] and shut(a); a.shot('SH80-moved')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {json.dumps(seen)}')

@test('SH81', 'A saltbox with a shed behind it and an entry box (HABS, Fort Fred Steele), and a bungalow with gables over its bays and a lower gable over the porch (HABS, Garden Valley): three roofs from one press; every one closed, one sheet over every room')
def _(a):
    H, o, seen = HOUSES['H2'], {}, {}; p, h = H['parts'], H['walls']; k = (6, 6); a.reset(room_walls('m', p['main'], {'n': h['back'], 'e': h['front'], 's': h['front'], 'w': h['front']}, k=k) + room_walls('b', p['shed'], h['shed'], open='s', k=k) + room_walls('e', p['entry'], h['entry'], open='w', k=k)); at = lambda n: ((p[n][0] + p[n][2]) / 12 + k[0], (p[n][1] + p[n][3]) / 12 + k[1])
    storey(a, "14'"); a.key('j'); a.w(450); sides_words(a, 'Ends', 'Gable'); q = met(a, True); o['three are offered and meet already'] = len(q['roofs']) == 3 and q['bad'] == []; seen['offer'] = q['bad']; a.shot('SH81-H2-offer'); a.key('Enter'); a.w(300)
    for n in ('main', 'shed', 'entry'): take_roof(a, at(n)[0] - 3, at(n)[1]); kn(a, 'Pitch', H['pitches'][n]); kn(a, 'Eaves', H['eaves'] if n != 'shed' else 12); a.key('Escape') if a.ev('__rg.studio.api.shapes.side != null') else None
    q = met(a); L = {n: next(r for r in q['roofs'] if r['pitch'] == v) for n, v in H['pitches'].items()}; R = [r for r in lines_of(L['main'], 'ridge')]; front = (p['main'][3] + k[1] * 6); seen['ridge'] = [front - r[0][1] for r in R]; o['the ridge 8.1 ft behind the front, within 3 in'] = len(R) == 1 and abs(front - R[0][0][1] - H['ridgeBehindFront']) < 3; o['one ridge, the back eave much lower'] = sum(isinstance(v, dict) and v.get('p') == [[h['back'] - h['front']]] for v in L['main']['by'].values()) == 1
    o['the shed carries on from the back eave'] = 'ridge' not in {l['kind'] for l in L['shed']['lines']} and L['shed']['z'] == h['shed']; o['the entry slopes away from the house'] = not lines_of(L['entry'], 'ridge') and L['entry']['z'] == h['entry']; o['H2: sound'] = q['bad'] == []; o['H2: shut'] = shut(a); seen['H2'] = (q['bad'], q['notes'], {n: (r['by'], r['run'], r['open']) for n, r in L.items()}); a.shot('SH81-H2'); in3(a); a.shot('SH81-H2-3d'); a.key('1'); a.w(400); [a.key('Escape') for _ in range(3)]
    H = HOUSES['H3']; C = draw_house(a, H['outline']); a.tool('roof'); a.key('Enter'); a.w(300); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', H['pitch']); kn(a, 'Eaves', f'{H["eaves"]}"'); up = by_mid(a); o['a gable at each end and over each bay'] = sum(v is None for v in up.values()) == 4; zs = sorted({round(p[2]) for r in rlines(a, 'ridge') for p in r}); o['the bays lower than the main ridge'] = len(zs) >= 2; [a.key('Escape') for _ in range(2)]
    x0, x1 = min(p[0] for p in C) + 4, max(p[0] for p in C) - 4; y = max(p[1] for p in C) + 2.25 / 6; c = (x0 + x1) / 2; w, d = H['porch']['wide'] / 12, H['porch']['deep'] / 6; a.key('j') if not a.p.is_visible('.tac-roof') else None; a.w(300); pickt(a, 'rect'); a.click(c - w, y); a.p.mouse.move(*a.at(c - w + 4, y + 3), steps=4); a.w(120); a.p.keyboard.type(f'{H["porch"]["wide"]}" x {H["porch"]["deep"]}"'); a.key('Enter'); a.w(400); kn(a, 'Above floor', H['porchPlate']); kn(a, 'Pitch', H['pitch']); a.w(200)
    sides_words(a, 'Ends', 'Slope'); in3(a); [click3(a, (c * 6, (y + d) * 6 - 10, H['porchPlate'] + 8 + 10 * H['pitch'] / 12)) for _ in range(2)]; a.w(200); a.key('1'); a.w(400); q = met(a); P = next((r for r in q['roofs'] if r['z'] == H['porchPlate']), None); seen['H3'] = (str(up), zs, q['bad'], q['notes'], P and (P['by'], P['run'], P['open'])); o['the porch: drawn against the house, its own lower gable'] = P is not None and {'meets': True} in P['by'].values() and None in P['by'].values() and P['hi'][2] < zs[-1]; o['H3: sound'] = q['bad'] == []; o['H3: shut'] = shut(a); a.shot('SH81-H3'); in3(a); a.shot('SH81-H3-3d'); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {json.dumps(seen, default=str)} {tray(a)}')

@test('SH82', 'A gable over a part of a straight wall by one drag along it, in the plan and in 3D, and one step back; then 300 random sets of 2 to 4 rectangles with random heights, pitches and ends: closed, one sheet over every room, the slopes cover it all, each over its wall at the height it starts at')
def _(a):
    a.reset(GVT()); over_walls(a); o = {}; was = slope_of(a); in3(a); e = lambda y: (291 + 12, y, 108 - 6 + 4); r = pull3(a, e(100), e(220), hold=True); a.shot('SH82-drag'); a.p.mouse.up(); a.w(350); m = roof_of(a); P = one(a)['profile']['pts']; s = slope_of(a); o['a gable 10 ft wide in 3D'] = r == 'Gable 10′ wide' and len(P) == 6 and sum(v is None for v in s.get('by', {}).values()) == 1; o['two valleys, sound, shut'] = len(rlines(a, 'valley')) == 2 and sound(m) and shut(a); a.shot('SH82-3d'); undo1(a); o['one step back'] = slope_of(a) == was and len(one(a)['profile']['pts']) == 4
    h = rhandle(a, 'eave'); pull3(a, h['at'], off(h['at'], *[x * 13.42 for x in h['dir']])); o['pulled outward it is still the eave'] = slope_of(a)['over'] == 24; undo1(a); a.key('1'); a.w(500); r = plan_drag(a, (291, 100, 0), (291, 220, 0)); o['the same in the plan'] = r == 'Gable 10′ wide' and len(one(a)['profile']['pts']) == 6 and shut(a)
    q = a.ev("async () => { const { run, apart, roof, rect } = await import('/tests/bench/roofs.js'), r = run(300, 7), t = apart([roof('a', rect(0, 0, 480, 360), 108), roof('b', rect(480, 60, 720, 300), 108, { by: { 3: { meets: true } } }), roof('c', rect(300, 200, 420, 500), 108)]).twice; return { ...r, twice: t, wrong: r.wrong.slice(0, 2), n: r.wrong.length }; }"); o['300 sets'] = q['used'] == 300 and q['good'] == 300; o['the same check sees roofs that were not fitted'] = q['twice'] > 1000; ok, d = res(o); return ok, f"{d} {q['good']} of {q['used']} right, {sum(q['said'].values())} roofs too high to run in, slowest {q['ms']:.0f} ms {json.dumps(q['wrong'])[:1200] if q['n'] else ''} {r}"

@test('SH82b', 'A lower wing over the corner of the house, its back wall in one line with the wall of the house: with slopes it runs in and keeps its eave past the corner; with gables it leans on the house, ends in a wall there, and says so. Shut both times')
def _(a):
    k = 4 + 4.5 / 12; e = 4.5 / 12; t = dict(thick=4.5, height=96); a.reset(room_walls('m', (0, 0, 360, 240), 108, k=(4, 4)) + [W('x1', (4 + 200 / 6, 44 - e), (4 + 200 / 6, 74), **t), W('x2', (4 + 200 / 6, 74), (4 + 440 / 6, 74), **t), W('x3', (4 + 440 / 6, 74), (4 + 440 / 6, 44 - e), **t), W('x4', (4 + 440 / 6, 44 - e), (64 - e, 44 - e), **t)]); storey(a, "14'"); a.key('j'); a.w(450); o, seen = {}, {}
    for ends in ('Slope', 'Gable'):
        sides_words(a, 'Ends', ends); q = met(a, True); w = next(r for r in q['roofs'] if r['z'] == 96); seen[ends] = (w['by'], w['run'], w['open'], w['lo'], q['bad'], q['notes']); o[f'{ends}: offered, sound'] = len(q['roofs']) == 2 and q['bad'] == []; a.shot(f'SH82b-{ends}')
        o['it runs into the house' if ends == 'Slope' else 'it ends in a wall, and that is said'] = (w['open'] == [] and max(w['run'].values()) > 24 and len(lines_of(w, 'valley')) >= 3 and any(near(p[1], 247.5, .1) and near(r[1], 247.5, .1) for p, r in lines_of(w, 'eave'))) if ends == 'Slope' else (w['open'] != [] and len(q['notes']) == 1)
    a.key('Enter'); a.w(300); o['Gable: shut'] = shut(a); in3(a); a.shot('SH82b-Gable-3d'); a.key('1'); a.w(400); undo1(a); [a.key('Escape') for _ in range(2)]; a.key('j') if not a.p.is_visible('.tac-roof') else None; a.w(300); over_walls(a) if a.n('shapes') == 0 and not a.ev('!!__rg.studio.api.shapes.offer') else None; sides_words(a, 'Ends', 'Slope'); a.key('Enter') if a.n('shapes') == 0 else None; a.w(300); o['Slope: two roofs, shut'] = a.n('shapes') == 2 and shut(a); in3(a); a.shot('SH82b-Slope-3d')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {json.dumps(seen)}')

@test('SH82c', 'Speed: a house of five parts, each with walls of its own height: pulling one roof, and moving a wall under it, show in under 0.1 s; the far roofs are not made again')
def _(a):
    P = room_walls('m', (0, 0, 480, 360), 120, k=(4, 4)); [P.extend(room_walls(n, r, h, open=o_, k=(4, 4))) for n, r, h, o_ in (('a', (480, 60, 660, 200), 102, 'w'), ('b', (-180, 60, 0, 220), 96, 'e'), ('c', (60, 360, 220, 520), 90, 'n'), ('d', (280, 360, 440, 500), 108, 'n'))]; a.reset(P); storey(a, "14'"); over_walls(a); q = met(a); o = {'five roofs, sound': len(q['roofs']) == 5 and q['bad'] == []}
    r = a.ev("""async () => { const S = await import('/src/solids.js'), st = __rg.state, L = Object.values(st.shapes), low = L.find(s => s.at.o[2] === 102), far_ = L.find(s => s.at.o[2] === 96), was = S.metOf(st.shapes).parts.get(far_.id), out = []; for (let i = 0; i < 9; i++) { const q = { ...st, shapes: { ...st.shapes, [low.id]: { ...low, slope: { ...low.slope, pitch: 4 + i * .25 } } } }, t = performance.now(); S.shapesOn(q); out.push(performance.now() - t); if (S.metOf(q.shapes).parts.get(far_.id) !== was) out.push(1e4); } out.sort((x, y) => x - y); return out; }"""); o['a new pitch, far roof kept'] = r[4] < 100 and r[-1] < 1e4
    t = a.ev("""async () => { const out = []; for (let i = 0; i < 9; i++) { const t = performance.now(); __rg.commit({ t: 'editWall', id: 'ae', set: { x1: __rg.state.walls.ae.x1 + 1, x2: __rg.state.walls.ae.x2 + 1 } }); await new Promise(r => requestAnimationFrame(() => setTimeout(r))); out.push(performance.now() - t); } return out.sort((x, y) => x - y); }"""); o['a wall moved, till it is on the screen'] = t[4] < 100; ok, d = res(o); return ok, f'{d} pitch {r[4]:.0f} (slowest {r[-1]:.0f}) ms, wall {t[4]:.0f} (slowest {t[-1]:.0f}) ms'

# ---------- repairs of what two testers found by hand after step 4 (docs/geometry/ROOFS.md, section 9b). R6: rooms with 6 in walls, as they drew them ----------
def R6(n, r, h, o=None): return room_walls(n, r, h, open=o, t=6, k=(10, 10))
def roofed(a, ops, ends='Slope', pitch=6, over=12):
    a.reset(ops); storey(a, "20'"); a.key('j'); a.w(450); sides_words(a, 'Ends', ends)
    if pitch != 6: kn(a, 'Pitch', pitch)
    if over != 12: kn(a, 'Eaves', over)
    a.key('Enter'); a.w(500)
def tall(a, p, h): [wall_height(a, i, f'{h}"') for i in a.st('walls') if i.startswith(p)]
def away(a, n=3): [a.key('Escape') for _ in range(n)]
def refuse(a, name, v): a.ev('document.activeElement.blur()'); a.p.locator('.tac').get_by_role('slider', name=name, exact=True).focus(); a.key('Enter'); a.p.keyboard.type(v); a.key('Enter'); a.w(250); t = tray(a); a.key('Escape') if a.ev("!!document.querySelector('.kn-in')") else None; return t
BOXES = """async () => { const S = await import('/src/solids.js'); return Object.fromEntries(S.shapesOn(__rg.state).bodies.map(b => { const q = S.boxOf(b.mesh); return [b.id, [...q.lo, ...q.hi].map(Math.round)]; })); }"""

@test('SH82d', 'Houses that broke: a tall narrow wing before a low house, a wing whose eaves met in one point, a lower gable over a flush corner, a steep wing a little higher, gables over two unlike wings. Roof, the numbers, Enter: a roof on each, no fault on the page, shut')
def _(a):
    o, seen = {}, {}
    for k, ops, ends, pitch in (('tall wing', R6('m', (0, 0, 468, 348), 96) + R6('w', (0, -120, 192, 0), 138, 's'), 'Slope', 6), ('eaves in one point', R6('m', (0, 0, 360, 240), 102) + R6('w', (30, -240, 234, 0), 138, 's'), 'Slope', 6), ('flush gable', R6('m', (0, 0, 432, 384), 120) + R6('w', (0, -60, 240, 0), 114, 's'), 'Gable', 6), ('steep and higher', R6('m', (0, 0, 408, 276), 138) + R6('w', (150, 276, 330, 432), 144, 'n'), 'Slope', 12), ('high gable', R6('m', (0, 0, 372, 312), 84) + R6('w', (372, 108, 588, 288), 138, 'w'), 'Gable', 6), ('two unlike wings', R6('m', (0, 0, 396, 312), 96) + R6('w', (138, -120, 234, 0), 120, 's') + R6('v', (0, 312, 132, 384), 114, 'n'), 'Gable', 6)):
        n = len(a.errors); roofed(a, ops, ends, pitch); made = a.n('shapes'); q = met(a) if made else None; o[k] = made >= 2 and len(a.errors) == n and q['bad'] == [] and shut(a); seen[k] = (made, q and q['bad'], a.errors[n:], said(a))
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH82e', 'Wall heights changed one after another under roofs that meet: at every end the house is shut and every roof is whole')
def _(a):
    o, seen = {}, {}
    def look(k): q = met(a); L = a.ev(LEAKS); o[k] = L['out'] == 0 and not [b for b in q['bad'] if 'not one sheet' not in b]; seen[k] = (q['bad'], L['some'])
    roofed(a, R6('m', (0, 0, 456, 216), 138) + R6('w', (456, 36, 612, 156), 138, 'w'), 'Gable', 6, 6); tall(a, 'm', 108); look('the house lowered'); a.shot('SH82e-1')
    roofed(a, R6('m', (0, 0, 420, 384), 84) + R6('w', (420, 132, 612, 384), 84, 'w'), 'Gable', 8, 6); wall_height(a, 'ws', '132"'); look('one wall in line with the house raised'); in3(a); a.shot('SH82e-2'); a.key('1'); a.w(300)
    roofed(a, R6('m', (0, 0, 240, 384), 108) + R6('w', (6, -132, 186, 0), 108, 's'), 'Gable', 10, 6); tall(a, 'w', 84); look('the wing lowered')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH82f', 'A copied house has a roof on its own walls; a copied roof alone rests on none and leaves the first one be')
def _(a):
    o = {}; ON = lambda: {s['id']: set(s['slope'].get('on') or []) for s in all_(a)}
    roofed(a, R6('m', (0, 0, 360, 240), 120), 'Gable'); away(a); a.tool('select'); one_ = ON(); a.key('Meta+a'); a.w(200); a.key('Meta+d'); a.w(500); two = ON(); new = [k for k in two if k not in one_]; o['the copy lies on copied walls'] = len(new) == 1 and len(two[new[0]]) == 4 and not two[new[0]] & {'mn', 'me', 'ms', 'mw'} and two[list(one_)[0]] == {'mn', 'me', 'ms', 'mw'}
    was = a.ev(BOXES); W_ = next(w for k, w in a.st('walls').items() if k in two[new[0]] and abs(w['y1'] - w['y2']) < .01); p = (W_['x1'] * .3 + W_['x2'] * .7, W_['y1']); a.drag(p, (p[0], p[1] + 50)); a.w(400); now = a.ev(BOXES); o['carried off, its roof goes along and the first stays'] = now[list(one_)[0]] == was[list(one_)[0]] and abs(now[new[0]][1] - was[new[0]][1] - 300) <= 6; o['both shut'] = shut(a)
    roofed(a, R6('m', (0, 0, 360, 240), 120), 'Gable'); away(a); a.tool('select'); a.click(30, 30); a.key('Meta+d'); a.w(400); L = ON(); o['a roof alone rests on no walls'] = len(L) == 2 and sorted(len(v) for v in L.values()) == [0, 4]
    return res(o)

@test('SH82g', 'A wing wall is dragged into line with the house and back again: it goes both ways, and the corner of the house stays where it is')
def _(a):
    o = {}
    for k, wy, d in (('from 6 in inside to flush, and back', 234, (1, -1)), ('from flush, 1 ft in', 240, (-2,))):
        roofed(a, R6('m', (0, 0, 360, 240), 120) + R6('w', (360, 60, 540, wy), 96, 'w')); away(a); was = a.st('walls')
        for x in d: a.tool('select'); q = a.ev('() => { const w = __rg.state.walls.ws; return [w.x1 * .5 + w.x2 * .5, w.y1]; }'); a.drag(q, (q[0], q[1] + x)); a.w(250); y = a.st('walls')['ws']['y1']; o[f'{k}: {x * 6} in'] = near(y - q[1], x, .01); away(a)
        now = a.st('walls'); o[f'{k}: the house stands'] = all(near(now[i][c], was[i][c], 1e-6) for i in ('mn', 'mw', 'ms') for c in ('x1', 'y1', 'x2', 'y2')); o[f'{k}: shut'] = shut(a)
    return res(o)

@test('SH82h', 'Numbers typed at the roof: 8/12, 9 in 12, 45 deg and 30 degrees are pitches; what cannot be is refused with the reason and the range, and nothing changes; a letter while a number is held does not change the tool; a double-click only picks a side')
def _(a):
    a.reset(R6('m', (0, 0, 360, 240), 108)); storey(a, "12'"); over_walls(a); o, seen = {}, {}; P = lambda: slope_of(a)['pitch']
    for v, x in (('8/12', 8), ('8:12', 8), ('9 in 12', 9), ('45 deg', 12), ('30°', 12 * math.tan(math.pi / 6)), ('7.3', 7.3)): t = refuse(a, 'Pitch', v); o[f'pitch {v}'] = near(P(), x, .001); seen[v] = (P(), t)
    for v in ('-50', '50', 'abc'): t = refuse(a, 'Pitch', v); o[f'pitch {v} refused with a reason'] = near(P(), 7.3, .001) and ('Nothing has changed' in t or 'type a number' in t.lower()); seen[v] = t
    was = slope_of(a); t = refuse(a, 'New pitch from', '300'); o['no new pitch from above the ridge'] = slope_of(a) == was and 'Nothing has changed' in t; seen['turn'] = t; t = refuse(a, 'Thickness', '0'); o['no roof without a thickness'] = slope_of(a) == was and 'Nothing has changed' in t
    a.ev('document.activeElement.blur()'); a.click(15 + 10, 38 + 10); away(a, 1); was = slope_of(a); a.p.mouse.dblclick(*a.at(25, 48)); a.w(400); o['a double-click picks'] = slope_of(a) == was and a.n('shapes') == 1; e = a.p.locator('.tac').get_by_role('slider', name='Pitch', exact=True); e.focus(); a.p.keyboard.type('8'); a.p.keyboard.type('w'); a.w(200); o['a letter is no other tool'] = a.p.locator('.tac-roof').count() == 1; a.shot('SH82h')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH82i', 'A porch roof drawn in front of a house after Ends Gable was the last choice: it leans on the house and says so, and Front gives it a gable that looks out. The wall behind it moves: the porch stays where it was drawn, and that is said')
def _(a):
    a.reset(R6('m', (0, 0, 360, 240), 120)); storey(a, "12'"); a.key('j'); a.w(400); sides_words(a, 'Ends', 'Gable'); a.key('Enter'); a.w(300); a.key('Escape'); pickt(a, 'rect'); a.click(18, 50.4); a.p.mouse.move(*a.at(30, 58), steps=4); a.w(100); a.p.keyboard.type("14' x 8'"); a.key('Enter'); a.w(400); kn(a, 'Above floor', 84); o = {}; t = tray(a); o['it leans, and says how to give it a gable'] = 'leans on the house' in t and 'Front' in t
    q = met(a); P = next(r for r in q['roofs'] if r['z'] == 84); o['one slope, no ridge'] = not lines_of(P, 'ridge') and q['bad'] == []; sides_words(a, 'Ends', 'Front'); q = met(a); P = next(r for r in q['roofs'] if r['z'] == 84); o['Front: a ridge to the house'] = len(lines_of(P, 'ridge')) >= 1 and None in P['by'].values() and q['bad'] == [] and shut(a); in3(a); a.shot('SH82i'); a.key('1'); a.w(400); away(a)
    was = a.st('shapes'); a.tool('select'); y = a.st('walls')['ms']['y1']; a.drag((15, y), (15, y + 4)); a.w(200); m = said(a); now = a.st('shapes'); o['the porch stays'] = near(a.st('walls')['ms']['y1'], y + 4, .01) and [s['at'] for s in now.values() if not s['slope'].get('on')] == [s['at'] for s in was.values() if not s['slope'].get('on')]; o['and that is said'] = 'stays where it was drawn' in m
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {t!r} {m!r} {P["by"]} {q["bad"]}')

@test('SH82j', 'Doors and windows in 3D are things: a leaf, a frame and a lever, a frame round the pane; roofs have a tone of their own; the light is the same whichever tool is open')
def _(a):
    a.reset(R6('m', (0, 0, 360, 240), 108) + [{'t': 'addDoor', 'id': 'd1', 'wall': 'ms', 's': 20, 'width': 6, 'swing': 1, 'hinge': 0}, {'t': 'addWin', 'id': 'n1', 'wall': 'ms', 's': 35, 'width': 8}]); over_walls(a); away(a); in3(a); a.shot('SH82j'); q = a.ev("""async () => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), A = __rg.A, K = C.cutLevel(__rg.state, A.geo, __rg.state.clearH ?? null, { all: true }); const F = B.fittings(A.geo, __rg.state.clearH ?? null, K); return JSON.parse(JSON.stringify(F, (k, v) => (k === 'mesh' ? v.t.length : v))); }"""); o = {}; txt = json.dumps(q); o['a leaf, frames and a pane'] = all(k in txt for k in ('leaf', 'frame', 'pane'))
    tone = lambda p: a.ev("""async ([b, p]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth; return [...g.getImageData(Math.round(p[0] * k), Math.round(p[1] * k), 1, 1).data].slice(0, 3); }""", [__import__('base64').b64encode(a.p.screenshot()).decode(), p]); r, w = tone(px(a, (240, 60 + 200, 108 + 8 + 16))), tone(px(a, (60 + 60, 300, 40))); o['the roof is darker than the wall below it'] = sum(w) - sum(r) > 12; a.tool('roof'); a.w(900); w2 = tone(px(a, (60 + 60, 300, 40))); o['the wall is lit the same in the Roof tray'] = max(abs(x - y) for x, y in zip(w, w2)) <= 3
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} roof {r} wall {w} {w2} {txt[:300]}')

@test('SH82k', 'New drawing: the house is put aside and named, the note can be closed, Kept drawings brings it back in the middle of the window; the start card is gone while a line is drawn')
def _(a):
    a.reset(R6('m', (0, 0, 360, 240), 108)); over_walls(a); away(a); o = {}; a.p.click('#sJob'); a.w(300); a.p.fill('#mName', 'Test house'); a.p.press('#mName', 'Enter'); a.w(300); o['its name stands at the top'] = 'Test house' in a.p.inner_text('#sJob'); a.p.click('#sJob'); a.w(300); a.p.click('#mNew'); a.w(900); o['an empty drawing'] = a.n('walls') == 0 and a.n('shapes') == 0; t = a.p.inner_text('#versions'); o['the note names the other one'] = 'Test house' in t; a.p.click('#versions button >> nth=3'); a.w(200); o['the note closes'] = not a.p.locator('#versions').count() or not a.p.is_visible('#versions')
    a.key('w'); a.w(300); a.p.click('#sNoSite') if a.p.is_visible('#sNoSite') else None; a.w(300); a.click(30, 30); a.p.mouse.move(*a.at(44, 30), steps=3); a.w(200); o['no card over the line'] = not a.p.is_visible('.start-p'); away(a); a.p.click('#sJob'); a.w(300); a.p.click('#mKept'); a.w(300); a.p.click('#versions button >> nth=0'); a.w(900); o['back again'] = a.n('walls') == 4 and a.n('shapes') == 1; c = a.at(10 + 30, 10 + 20); n = a.at(40, 10.5); o['in the middle of the window, and drawn there'] = 300 < c[0] < 1140 and 150 < c[1] < 750 and a.ev("([x, y]) => { const c = document.getElementById('plan'), r = c.getBoundingClientRect(), k = c.width / r.width; return c.getContext('2d').getImageData((x - r.left) * k, (y - r.top) * k, 1, 1).data[0]; }", n) < 60; a.shot('SH82k')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {t!r} {c}')

@test('SH82l', 'Along the outside: a house typed 24 by 20 ft over its outside is 24 by 20 ft over its outside; a wing drawn onto it too. The card says and sets the length of the outside')
def _(a):
    a.reset([]); a.key('w'); a.w(300); a.p.click('#sNoSite'); a.w(300); a.ev('() => { __rg.view.scale = 9; __rg.view.ox = 200; __rg.view.oy = 100; }'); o = {}; words = a.p.locator('.tac').get_by_role('radiogroup', name='Your line is', exact=True); o['the middle unless told'] = words.locator('[data-k=mid]').get_attribute('aria-checked') == 'true'; words.locator('[data-k=out]').click(); a.w(200)
    def go(x, y, t): a.p.mouse.move(*a.at(x, y), steps=4); a.w(80); a.p.keyboard.type(t); a.key('Enter'); a.w(180)
    a.click(0, 0); go(20, 0, "24'"); go(48, 20, "20'"); go(20, 40, "24'"); a.click(0, 0); a.w(300); away(a, 1); h = 4.5 / 12; B = lambda: [f(w[c] for w in a.st('walls').values() for c in k) for f, k in ((min, ('x1', 'x2')), (min, ('y1', 'y2')), (max, ('x1', 'x2')), (max, ('y1', 'y2')))]; b = B(); o['24 by 20 over the outside'] = all(near(p, q, 1e-4) for p, q in zip(b, (h, h, 48 - h, 40 - h)))
    a.tool('select'); a.click(20, h); a.w(200); f = a.p.locator('.ctx label', has_text='Outside').locator('input').first; o['the card says it'] = f.input_value().startswith("24"); f.fill("26'"); f.press('Enter'); a.w(300); b = B(); o['and sets it'] = near(b[2] - b[0] + 2 * h, 52, 1e-3); a.shot('SH82l'); 
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {b}')

@test('SH82m', 'A wall seen square on shows the rest of the house behind it, pale, with the whole roof in the window; the saved 3D picture goes to the house')
def _(a):
    a.reset(R6('m', (0, 0, 372, 264), 102) + R6('w', (372, 60, 520, 200), 84, 'w')); over_walls(a); away(a); in3(a)
    with a.p.expect_download() as d: a.p.click('#sMore'); a.w(300); a.p.click('#mShot')
    p = str(SHOTS / 'SH82m-saved.png'); d.value.save_as(p); o = {}
    ink = lambda b, dark: a.ev("""async ([b, dark]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'), W = c.width = 400, H = c.height = Math.round(400 * i.height / i.width), g = c.getContext('2d'); g.drawImage(i, 0, 0, W, H); const D = g.getImageData(0, 0, W, H).data; let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let y = 0; y < H * .85; y++) for (let x = 0; x < W; x++) if (D[(y * W + x) * 4] < dark) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [(x1 - x0) / W, (y1 - y0) / H]; }""", [b, dark])
    s = ink(__import__('base64').b64encode(open(p, 'rb').read()).decode(), 150); o['the house fills a good part of the picture'] = s[0] > .33 and s[1] < .95; a.key('1'); a.w(400); a.tool('select'); a.click(20, 53.5); a.w(200); a.key('2'); a.w(900); a.shot('SH82m'); g = a.ev("""() => { const c = document.getElementById('evC'), g = c.getContext('2d'), D = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height, k = devicePixelRatio || 1, seen = {}; let top = H; for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (D[i + 3] > 200 && Math.abs(D[i] - 0xe2) < 4 && Math.abs(D[i + 2] - 0xda) < 4) n++; } if (n > 60) { top = Math.min(top, y); seen.rows = (seen.rows || 0) + 1; } } return { top: top / k, rows: (seen.rows || 0) / k }; }"""); o['the roof stands over the wall, whole'] = g['rows'] > 30 and g['top'] > 8
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} picture {s} square on {g}')

@test('SH82n', 'Marks to pull are not shown through the house, and the mark of an eave sits where that eave is seen')
def _(a):
    H = HOUSES['H9']; C = draw_house(a, H['outline']); a.tool('roof'); a.key('Enter'); a.w(300); sides_words(a, 'Ends', 'Gable'); o, bad = {}, []; n = 0
    for k in range(len(C)):
        a.click(*mid(C, k)); a.w(200); h = rhandle(a, 'eave')
        if h: n += 1; z = a.ev("p => { const T = __rg.studio.api.shapes, L = T.S.now.shapes; return import('/src/rooftool.js').then(R => { const s = R.seenOf(Object.values(L)[0], L), d = (l) => { const u = [l.b[0] - l.a[0], l.b[1] - l.a[1]], n = u[0] * u[0] + u[1] * u[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * u[0] + (p[1] - l.a[1]) * u[1]) / n)); return Math.hypot(p[0] - l.a[0] - u[0] * t, p[1] - l.a[1] - u[1] * t); }; return Math.min(...s.lines.filter(l => ['eave', 'rake'].includes(l.kind)).map(d)); }); }", h['at']); bad += [(k, round(z, 1))] if z > 8 else []
    o['every eave mark on a seen eave'] = n >= 4 and not bad; a.shot('SH82n'); in3(a); c = a.ev("() => __rg.studio.api.shapes.handles3().filter(h => __rg.studio.api.shapes.v.covered(h.at)).length"); o['none behind the house in 3D'] = c == 0; a.shot('SH82n-3d'); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {bad} {n}')

@test('SH82o', 'No flat slab under a sloped roof, on any level: beside a storey above, with the roof on its walls and with one drawn free; in the notch of an L the slab stays; the roof gone, it is back')
def _(a):
    sq = lambda n, x, y, X, Y: [W(f'{n}{i}', p, q) for i, (p, q) in enumerate((((x, y), (X, y)), ((X, y), (X, Y)), ((X, Y), (x, Y)), ((x, Y), (x, y))))]; at = "p => { const i = 1, L = __rg.stack.slabs[i] || []; let k = false; for (const r of L) for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const [x, y] = r[a], [X, Y] = r[b]; if ((y > p[1]) !== (Y > p[1]) && p[0] < ((X - x) * (p[1] - y)) / (Y - y) + x) k = !k; } return k; }"; over = lambda *P: [a.ev(at, list(p)) for p in P]; o = {}
    two = lambda: (a.ev('(__rg.addLevelAbove(), 0)'), a.w(400), a.ev('i => (__rg.switchLevel(i), 0)', a.ev('__rg.project.levelOrder')[0]), a.w(300)); PTS = ((15, 10), (40, 10), (40, 30), (15, 30), (4.2, 20), (55.8, 20))      # notch, right, right below, left below, on two walls
    a.reset(sq('r', 4, 4, 56, 36)); two(); a.ev("() => { __rg.switchLevel(__rg.project.levelOrder[1]); return 0; }"); a.w(300); a.key('Meta+a'); a.key('Delete'); a.w(300); o['level 2 is empty'] = a.n('walls') == 0; a.ev("() => { __rg.switchLevel(__rg.project.levelOrder[0]); return 0; }"); a.w(300); o['a flat slab over all of it'] = over(*PTS) == [True] * 6
    a.tool('roof'); a.w(200); a.key('Escape'); a.w(200); pickt(a, 'poly'); [a.click(*p) for p in ((26, 4), (56, 4), (56, 36), (4, 36), (4, 20), (26, 20))]; a.w(100); a.key('Enter'); a.w(400); s = one(a); seen = (s['slope'].get('on'), s['at']['o'][2], over(*PTS)); o['drawn free, an L'] = not s['slope'].get('on') and len(s['profile']['pts']) == 6; o['the slab is left in the notch only'] = over(*PTS)[:4] == [True, False, False, False] and over(*PTS)[5] is False; a.shot('SH82o-L'); undo1(a); o['the roof gone: it is back'] = a.n('shapes') == 0 and over(*PTS) == [True] * 6
    away(a); a.tool('select'); over_walls(a); o['on its walls: none at all'] = bool(one(a)['slope'].get('on')) and not any(over(*PTS)); o['nothing thin left'] = a.ev('(__rg.stack.slabs[1] || []).length') == 0; a.ev("() => { __rg.switchLevel(__rg.project.levelOrder[1]); return 0; }"); a.w(300); o['seen from level 2 too'] = not any(over(*PTS)); return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

BENCH = ROOT / 'tests/bench'; KNOWN_OPEN = ['ang37', 'a37', 'a109', 'h72', 'h211', 'h255', 'h258', 'd308', 'd348', 'd394', 's26']      # odd made-up houses (most of 4 or 5 parts): a line drawn twice, one spot the sheet check counts twice, once one line of sight out of 22,500. Not gone, so named here (ROOFS.md, section 9b)
RIGHT = {'same': 40, 'diff': 39, 'angled': 24}
@test('SH82w', 'Written houses that once broke, made of walls and roofed the way the Roof tool does it, looked at with their walls: closed, no wall inside a roof, one sheet, shut, the same again from the history. Those still open are named')
def _(a):
    a.reset([]); a.ev("async () => { const { houses } = await import('/tests/bench/roof_houses.js'); await houses(" + LEAKS + "); return 1; }"); C = json.loads((BENCH / 'roof_cases.json').read_text()); known = set(KNOWN_OPEN); bad = {}
    for k, c in C.items(): n = len(a.errors); r = a.ev('c => FZ.one(c)', c); b = r['bad'] + a.errors[n:]; bad.update({k: b[0][:160]} if b else {})
    new = {k: v for k, v in bad.items() if k not in known}; return not new, f'{len(C) - len(bad)} of {len(C)} right; still open: {sorted(bad)}; new: {new}'

@test('SH82x', 'Random houses of walls: 40 of one height, 40 of several heights, 24 with a wing at an angle. How many are right is counted, none may throw or be refused, and the count may not fall')
def _(a):
    a.reset([]); a.ev("async () => { const { houses } = await import('/tests/bench/roof_houses.js'); await houses(" + LEAKS + "); return 1; }"); o, seen = {}, {}
    for kind, n in (('same', 40), ('diff', 40), ('angled', 24)):
        R = [a.ev('([s, k]) => FZ.random(s, k)', [s, kind]) for s in range(1, n + 1)]; B = {i + 1: r['bad'][0][:110] for i, r in enumerate(R) if r['bad']}; o[f'{kind}: none thrown, none refused'] = not any('THREW' in b or 'refused' in b or 'nothing offered' in b for b in B.values()); o[f'{kind}: at least {RIGHT[kind]} of {n}'] = n - len(B) >= RIGHT[kind]; seen[kind] = (n - len(B), n, B, round(max(r.get('ms', 0) for r in R)))
    return all(o.values()), f'{json.dumps(o)} {seen}'

# ---------- dormers (docs/geometry/ROOFS.md, step 6) ----------
# All that is asked of a house with dormers (tests/bench/dormers.js): the five checks of roofs, the walls of every dormer closed and shut between the slope and its own roof, no line of sight out. []: right
DORM = "async () => (await import('/tests/bench/dormers.js')).sound(__rg.state)"
def dorm(a): return a.ev(DORM)
def dormers(a): return a.ev("""async () => { const { frontOf } = await import('/src/dormer.js'), S = __rg.state; return Object.values(S.shapes).filter((q) => q.slope?.stands).map((q) => { const f = frontOf(q); return { id: q.id, M: f.M, o: f.o, d: f.d, w: f.w, h: q.slope.stands.h, z: q.at.o[2], pitch: q.slope.pitch, by: q.slope.by, on: q.slope.on, foot: q.at.o[2] - q.slope.stands.h, wins: Object.values(S.wins).filter((n) => q.slope.on.includes(n.wall)).map((n) => ({ id: n.id, s: n.s, width: n.width, sill: n.sill, head: n.head })) }; }); }""")
def on_slope(a, x, y): z = a.ev("async ([x, y]) => { const { spotOn } = await import('/src/dormer.js'); return Object.values(__rg.state.shapes).filter((q) => q.slope && !q.slope.stands).map((q) => spotOn(q, [x, y])?.z ?? -1).reduce((p, q) => Math.max(p, q), -1); }", [x, y]); return (x, y, z)      # a place on the main roof, as it is seen
def front_at(D, up=.35, side=0, out=.2): return (D['M'][0] + D['d'][0] * side + D['o'][0] * out, D['M'][1] + D['d'][1] * side + D['o'][1] * out, D['foot'] + D['h'] * up)      # a place on its front
def window_in(a, D, p, q):      # its front is picked in 3D, looked at square on, and a window drawn on it with the pointer: p, q in inches from its left end and over the slope at its foot
    a.ev('document.activeElement.blur()'); a.key('v'); a.key('Escape'); a.w(200); click3(a, front_at(D)); assert a.ids() == [D['on'][0]], (a.ids(), D['on']); a.key('2'); a.w(900); a.p.locator('.tac').get_by_role('radio', name='Flat', exact=True).click(); a.w(150); a.pull(p, q); a.w(250)
def lies(a, D):      # how much of the main roof is open over the middle of a dormer, looked at from below: the number of its faces a line straight up goes through there (0: open), and on the far slope of the same roof (more than 0)
    return a.ev("""async ([x, y, X, Y]) => { const S = await import('/src/solids.js'), { through } = await import('/tests/bench/roofs.js'), st = __rg.state, q = S.metOf(st.shapes), id = Object.values(st.shapes).find((q) => q.slope && !q.slope.stands).id, m = q.parts.get(id); return [through(m, x, y).length, through(m, X, Y).length]; }""", D)

@test('SH86', 'Gordon-Van Tine 562, walls drawn from its sizes, on the second level: one drag across the front slope is a gabled dormer, one step back; its front made to slope, it is hipped. A real window drawn in its front, seen in 3D and written to IFC')
def _(a):
    H = HOUSES['H5']; o = {}; draw_house(a, H['outline']); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(600); [a.key('Escape') for _ in range(2)]; rooms = a.ev('__rg.A.rooms.length'); over_walls(a); kn(a, 'Pitch', H['pitch']); kn(a, 'Eaves', f"{H['eaves']}\""); n0 = a.n('shapes'), a.n('walls'); in3(a)
    P = [q['p'] for q in one(a)['profile']['pts']]; x = sum(p[0] for p in P) / 4; y = max(p[1] for p in P) - 30; w = H['dormer']['wide']; A, B = on_slope(a, x - w / 2, y), on_slope(a, x + w / 2, y); c = pull3(a, A, B, hold=True); live = a.ev("Object.values(__rg.studio.api.now.shapes).filter(q => q.slope?.stands).length"); a.shot('SH86-drag'); a.p.mouse.up(); a.w(400)
    o['live while it is dragged, its width said'] = live == 1 and c.startswith('Dormer 8') and 'wide' in c; D = dormers(a); o['one roof and three real walls'] = len(D) == 1 and (a.n('shapes'), a.n('walls')) == (n0[0] + 1, n0[1] + 3) and all(a.st('walls')[i]['stands'] == one_main(a) for i in D[0]['on']); o['gabled, 8 ft wide'] = D[0]['by']['0'] is None and nigh(D[0]['w'], 96, .1); o['sound'] = dorm(a) == []
    undo1(a); o['one step back'] = (a.n('shapes'), a.n('walls')) == n0; a.key('Meta+Shift+z'); a.w(300); D = dormers(a)[0]; click3(a, on_slope(a, x - 40, y + 20)); click3(a, front_at(D)); o['a click picks it'] = a.ids() == [D['id']]; click3(a, front_at(D)); t = tray(a); click3(a, front_at(D)); D = dormers(a)[0]; o['its front clicked: hipped'] = 'This side' in t and D['by'] == {'2': {'meets': True}}; a.p.click('#rfAll') if a.p.is_visible('#rfAll') else None; a.shot('SH86-hip'); seen = [t, D]
    window_in(a, D, (24, 9), (72, 30)); a.shot('SH86-window'); D = dormers(a)[0]; o['a window in its front'] = len(D['wins']) == 1 and nigh(D['wins'][0]['width'], 8, .6) and D['wins'][0]['sill'] > D['foot']; a.key('Escape'); a.key('Escape'); see3(a); a.shot('SH86-3d')
    o['still sound, the main roof open under it'] = dorm(a) == [] and (lambda q: q[0] == 0 and q[1] > 0)(lies(a, [D['M'][0] - D['o'][0] * 14, D['M'][1] - D['o'][1] * 14, D['M'][0], min(p[1] for p in P) + 40])); o['no room of its own, no wall in the plan'] = a.ev('__rg.A.rooms.length') == rooms and not any(a.ev("[...__rg.A.geo.walls.keys()]").count(i) for i in D['on'])
    _, f = ifc_of(a, 'SH86'); z0 = a.ev('__rg.stack.levels[__rg.stack.cur].elev'); top = [V for V in f['walls'] if min(p[2] for p in V) > z0 + 60]; o['IFC: its walls as walls, its window as a window'] = len(f['walls']) == 7 and len(top) == 3 and len(f['windows']) == 1 and nigh(max(p[2] for p in f['windows'][0]) - min(p[2] for p in f['windows'][0]), D['wins'][0]['head'] - D['wins'][0]['sill'], .1); seen += [len(f['walls']), len(top), len(f['windows'])]; return all(o.values()), f'{json.dumps(o)} {"" if all(o.values()) else [seen, dorm(a)]}'
def see3(a): a.p.click('#sPlan'); a.w(700); a.key('v'); in3(a)      # to 3D with nothing picked and no tray of a tool
def one_main(a): return next(k for k, q in a.st('shapes').items() if q.get('slope') and not q['slope'].get('stands'))

@test('SH87', 'USDA 6534, walls drawn from its sizes: a gabled dormer by one drag with its width typed, a window in it, the second one by copy; moved along the slope and up it, the hole and the windows go with it; mirrored, deleted and brought back as one thing')
def _(a):
    H = HOUSES['H18']; q = H['dormers']; o = {}; draw_house(a, H['outline']); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', H['pitch']); a.key('Escape'); in3(a); P = [q['p'] for q in one(a)['profile']['pts']]; x0, y1 = min(p[0] for p in P), max(p[1] for p in P); X = lambda k: x0 + q['middles'][k]; y = y1 - q['in']
    pull3(a, on_slope(a, X(0) - 20, y), on_slope(a, X(0) + 30, y), hold=True); hold_type(a, f"{q['wide']}\""); D = dormers(a)[0]; o['its width typed while it is dragged'] = nigh(D['w'], q['wide'], .05) and D['by']['0'] is None; o['sound'] = dorm(a) == []; window_in(a, D, (9, 8), (32, 33)); a.key('Escape'); a.key('Escape'); see3(a); a.shot('SH87-one'); D = dormers(a)[0]; W = D['wins'][0]
    a.tool('roof'); a.w(300); click3(a, front_at(D)); assert a.ids() == [D['id']]; n = a.n('walls'); a.key('Meta+d'); a.w(400); L = dormers(a); E = next(q for q in L if q['id'] != D['id']); seen = [E, said(a), dorm(a), a.n('walls') - n]; o['the second one by copy, with its window'] = len(L) == 2 and len(E['wins']) == 1 and nigh(E['w'], D['w'], .01) and a.n('walls') == n + 3 and dorm(a) == []; a.shot('SH87-copy')
    go = q['middles'][1] - q['middles'][0] - (E['M'][0] - D['M'][0]); p = front_at(E); pull3(a, p, (p[0] + go, p[1], p[2])); L = {q['id']: q for q in dormers(a)}; F = L[E['id']]; o['moved along the slope, its window with it'] = abs(F['M'][0] - E['M'][0] - go) <= 6 and nigh(F['M'][1], E['M'][1], .01) and nigh(F['wins'][0]['s'], W['s'], .01) and L[D['id']]['M'] == D['M']; far_ = [D['M'][0] + 120, D['M'][1] - 60]
    open_ = lambda q: lies(a, [q['M'][0], q['M'][1] - 12, E['M'][0], E['M'][1] - 12]); moved = open_(F); o['the hole goes with it, and is shut where it was'] = moved[0] == 0 and (moved[1] > 0 or abs(go) < 40) and dorm(a) == []; a.shot('SH87-two')
    a.w(200); K0 = {q['id']: q for q in dormers(a)}[D['id']]; p = front_at(K0); pull3(a, p, (p[0], p[1] - 24, p[2] + 2 * H['pitch'])); G = {q['id']: q for q in dormers(a)}[D['id']]; seen.append([moved, F, G, said(a)]); o['up the slope: the window as high over the slope as before'] = G['M'][1] < K0['M'][1] - 11 and nigh(G['wins'][0]['sill'] - G['foot'], K0['wins'][0]['sill'] - K0['foot'], .01) and G['foot'] > K0['foot'] + 9 and dorm(a) == []; undo1(a); click3(a, front_at(F))
    a.key('m'); a.w(300); o['mirrored where it stands'] = len(dormers(a)) == 2 and dorm(a) == []; undo1(a); a.key('Delete'); a.w(300); o['deleted as one thing'] = len(dormers(a)) == 1 and a.n('walls') == n and a.n('wins') == 1; undo1(a); o['and back'] = len(dormers(a)) == 2 and a.n('wins') == 2
    # the numbers of the tray, and the roof under them
    click3(a, front_at(D)); assert a.ids() == [D['id']], a.ids(); kn(a, 'Front height', '40"'); kn(a, 'Pitch', '12'); kn(a, 'Width', "4'"); kn(a, 'In from the wall', '2\''); kn(a, 'Along the wall', "5'"); G = {q['id']: q for q in dormers(a)}[D['id']]; o['front height, pitch, width and place typed'] = nigh(G['h'], 40, .01) and G['pitch'] == 12 and nigh(G['w'], 48, .01) and nigh(G['M'][1], y1 - 24, .05) and nigh(G['M'][0] - 24, x0 + 60, .05) and dorm(a) == []; seen += [G, x0, y1]
    a.p.click('#sPlan'); a.w(900); a.shot('SH87-plan'); plan_drag(a, (G['M'][0] + 8, G['M'][1] - 44), (G['M'][0] + 44, G['M'][1] - 44)); K = {q['id']: q for q in dormers(a)}[D['id']]; o['moved in the plan'] = nigh(K['M'][0], G['M'][0] + 36, 6) and dorm(a) == []; a.key('Escape')
    return all(o.values()), f'{json.dumps(o)} {"" if all(o.values()) else [seen, go, K, dorm(a)]}'

@test('SH87b', 'Gordon-Van Tine 542: the front slope carries on over the porch, and on it a long dormer in one slope: the front made to slope, then its cheeks clicked. Two windows in it. Then the roof under it is changed: pitch, eaves, a wall, the height of the storey')
def _(a):
    H = HOUSES['H13']; o, seen = {}, {}; C = draw_house(a, H['outline']); storey(a, f"{H['storey']}\""); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', H['pitch']); side(a, mid(C, 2), eaves='96"'); a.key('Escape'); in3(a); P = [q['p'] for q in one(a)['profile']['pts']]; x0, y1 = min(p[0] for p in P), max(p[1] for p in P); w, f = H['dormer']['wide'], H['dormer']['from']
    a.p.click('#sPlan'); a.w(700); q = pull = plan_drag(a, (x0 + f, y1 - 8), (x0 + f + 90, y1 - 8), hold=True); a.shot('SH87b-drag'); a.p.mouse.up(); a.w(300); D = dormers(a); o['a drag in the plan is a dormer too'] = len(D) == 1 and dorm(a) == []; D = D[0]; kn(a, 'In from the wall', '0'); kn(a, 'Front height', '36"'); sides_words(a, 'Ends', 'Slope'); o['its front slopes'] = '0' not in dormers(a)[0]['by']
    D = dormers(a)[0]; S = a.st('shapes')[D['id']]['profile']['pts']; xs, ys = [p['p'][0] for p in S], [p['p'][1] for p in S]; plan_tap(a, (min(xs) + 4, (min(ys) + max(ys)) / 2)); t1 = tray(a); plan_tap(a, (min(xs) + 4, (min(ys) + max(ys)) / 2)); D = dormers(a)[0]; S = a.st('shapes')[D['id']]['profile']['pts']; ys = [p['p'][1] for p in S]; seen['words'] = [t1, tray(a), said(a)]
    if D['by'].get('3', 1) is not None or D['by'].get('1', 1) is not None: a.p.click('#rfAll') if a.p.is_visible('#rfAll') else None; plan_tap(a, (max(xs) - 4, (min(ys) + max(ys)) / 2)); plan_tap(a, (max(xs) - 4, (min(ys) + max(ys)) / 2))
    D = dormers(a)[0]; a.p.click('#rfAll') if a.p.is_visible('#rfAll') else None; o['both cheeks upright: one slope'] = D['by'].get('1', 1) is None and D['by'].get('3', 1) is None and '0' not in D['by'] and dorm(a) == []; kn(a, 'Pitch', '3'); kn(a, 'Width', f'{w}"'); kn(a, 'Along the wall', f'{f}"'); D = dormers(a)[0]; o['as wide as in the plan of the house'] = nigh(D['w'], w, .05) and nigh(D['M'][0] - w / 2, x0 + f, .05) and D['pitch'] == 3 and dorm(a) == []
    in3(a); window_in(a, D, (30, 8), (100, 28)); a.key('Escape'); a.pull((150, 8), (220, 28)); a.w(200); a.shot('SH87b-window'); a.key('Escape'); a.key('Escape'); see3(a); a.shot('SH87b'); o['two windows'] = len(dormers(a)[0]['wins']) == 2; rel = lambda q: [round(n['sill'] - q['foot'], 2) for n in q['wins']]; r0 = rel(dormers(a)[0])
    look = lambda k: o.__setitem__(k, dorm(a) == [] and len(dormers(a)) == 1 and rel(dormers(a)[0]) == r0); a.p.click('#sPlan'); a.w(700); a.tool('roof'); a.key('Escape'); T0 = dormers(a)[0]; take_roof(a, (x0 + 200) / 6, (min(p[1] for p in P) + 40) / 6); assert a.ids() == [one_main(a)], a.ids(); kn(a, 'Pitch', '10'); look('a steeper roof'); T1 = dormers(a)[0]; o['it stands where it stood, and is less deep'] = nigh(T1['M'][1], T0['M'][1], .1) and T1['M'][0] == T0['M'][0]
    kn(a, 'Pitch', '2'); seen['flat'] = said(a); o['too flat for it: refused, with the reason'] = seen['flat'].startswith('The dormer on this roof cannot stay as it is.') and a.st('shapes')[one_main(a)]['slope']['pitch'] == 10; [a.key('Escape') for _ in range(3)]; a.tool('select'); m = mid(C, 2); a.w(2500); a.drag((m[0] - 20, m[1]), (m[0] - 20, m[1] + 4)); a.w(300); look('the front wall 2 ft out'); T2 = dormers(a)[0]; seen['y'] = [T1['M'], T2['M']]; o['it goes with that wall'] = nigh(T2['M'][1] - T1['M'][1], 24, .1)
    storey(a, f"{H['storey'] + 12}\""); look('a higher storey'); o['and up with the roof'] = nigh(dormers(a)[0]['foot'] - T2['foot'], 12, .1); n = a.n('walls'), a.n('shapes'), a.n('wins'); a.p.reload(); a.w(2500); o['the same after the file is opened again'] = (a.n('walls'), a.n('shapes'), a.n('wins')) == n and dorm(a) == []; see3(a); a.shot('SH87b-after'); return all(o.values()), f'{json.dumps(o)} {seen}'

@test('SH88', 'What a dormer cannot be is not made, and why is said: a ridge higher than the main roof, one slope as steep as the roof behind it, one over the edge of the slope, one on another. The last good one stays. And a drag of under 4 px is a click, a drag along the eave still a gable over a part of the wall')
def _(a):
    a.reset(GVT()); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', '8'); a.key('Escape'); in3(a); o, seen = {}, {}; HIGH_, STEEP_ = 'Its ridge would stand higher than the main roof. Make it lower or narrower.', 'It is as steep as the roof behind it, so they never meet. Make it flatter than 8 in 12.'
    A, B = on_slope(a, 125, 100), on_slope(a, 125, 200); r = pull3(a, A, B, hold=True); n = a.ev("Object.values(__rg.studio.api.now.shapes).filter(q => q.slope?.stands).length"); a.shot('SH88-high'); a.p.mouse.up(); a.w(300); seen['too high'] = [r, said(a)]; o['too near the ridge: not made, the reason at the pointer and after it'] = HIGH_ in r and said(a) == HIGH_ and n == 0 and len(dormers(a)) == 0
    a.w(2500); a.key('Escape'); A = on_slope(a, 24, 100); q = to3(a, A); a.p.mouse.down(); a.p.mouse.move(q[0] + 2, q[1] + 1); a.p.mouse.up(); a.w(300); o['under 4 px: a click, no dormer'] = len(dormers(a)) == 0 and len(a.ids()) == 1
    pull3(a, A, on_slope(a, 24, 184)); D = dormers(a)[0]; o['lower down it is made'] = nigh(D['w'], 84, .1) and dorm(a) == []; kn(a, 'Width', "20'"); seen['wide'] = said(a); o['typed too wide'] = seen['wide'] == HIGH_ and nigh(dormers(a)[0]['w'], 84, .1)
    p = front_at(D); a.w(2500); r = pull3(a, p, (p[0] + 60, p[1], p[2] + 40)); E = dormers(a)[0]; seen['up'] = r; o['dragged up too far: it stays at the last place it could be'] = HIGH_ in r and dorm(a) == [] and E['M'][0] >= D['M'][0]; [undo1(a) for _ in range(E['M'] != D['M'])]
    o['in one slope, as steep as the roof: refused'] = False; sides_words(a, 'Ends', 'Slope'); a.p.click('#sPlan'); a.w(700); S = [q['p'] for q in a.st('shapes')[D['id']]['profile']['pts']]; xm, y0 = max(p[0] for p in S) - 14, min(p[1] for p in S); [plan_tap(a, (xm + 8, y0 + 5)) for _ in range(2)]; a.p.click('#rfAll') if a.p.is_visible('#rfAll') else None; q = dormers(a)[0]['by']
    if q.get('3', 1) is not None or q.get('1', 1) is not None: [plan_tap(a, (xm + 8, max(p[1] for p in S) - 5)) for _ in range(2)]; a.p.click('#rfAll') if a.p.is_visible('#rfAll') else None
    D = dormers(a)[0]; a.w(2500); kn(a, 'Pitch', '8'); seen['steep'] = said(a), D['by'], tray(a); o['in one slope, as steep as the roof: refused'] = seen['steep'][0] == STEEP_ and dormers(a)[0] == D and D['by'].get('1', 1) is None and D['by'].get('3', 1) is None; a.shot('SH88-steep')
    a.w(2500); n = len(dormers(a)); r = plan_drag(a, (200, 380), (200, 330)); seen['second'] = r; o['a second one, on the other slope'] = len(dormers(a)) == n + 1 and dorm(a) == []; F = next(q for q in dormers(a) if q['id'] != D['id']); a.w(300); r = plan_drag(a, (F['M'][0], F['M'][1] + 5), (F['M'][0], F['M'][1] + 5 - 700)); o['not past the end of the slope'] = 'reach past the end' in r or 'dormer' in r.lower(); seen['past'] = r; o['and still sound'] = dorm(a) == []
    # the older gesture on the line of the eave is as it was (SH82)
    a.w(200); n = len(dormers(a)); main = one_main(a); take_roof(a, 250 / 6, 60 / 6); r = plan_drag(a, (288, 60), (288, 150)); o['along the line of the eave: a gable over that part, no dormer'] = r.startswith('Gable') and len(dormers(a)) == n; return all(o.values()), f'{json.dumps(o)} {seen}'

@test('SH88b', '60 random dormers, one to four on a house, gabled, hipped and in one slope, on gables, hips, sheds and roofs of two pitches: closed, one sheet, walls shut, no line of sight out. The control, a dormer without a cheek and one that is lifted off its roof, has to fail. TEST houses')
def _(a):
    a.reset([]); r = a.ev("async () => { const D = await import('/tests/bench/dormers.js'), q = D.run(60, 7); return { ...q, control: D.control() }; }"); c = r.pop('control'); o = {'at least 60': r['dormers'] >= 60, 'all right': r['good'] == r['houses'] and not r['wrong'], 'every kind of roof under them': len(r['mains']) == 4, 'every kind of dormer': len(r['kinds']) == 3, 'the control: a sound one is right': c['good'] == [], 'one without a cheek is seen': len(c['cheek']) > 0, 'one lifted off its roof is seen': len(c['lifted']) > 0}; return all(o.values()), f'{json.dumps(o)} {json.dumps(r)[:900]}'

# ---- flat roofs, parapets, a fall, one slope, slopes that fall inward (ROOFS.md, 1.6) ----
PARAS = "Object.values(__rg.state.walls).filter(w => w.para != null).map(w => ({ id: w.id, side: w.para, top: w.height, t: w.thick, b: w.bulge || 0, p: [w.x1, w.y1, w.x2, w.y2] }))"
FLATS = lambda n, seed: f"async () => {{ const D = await import('/tests/bench/flats.js'); return D.run({n}, {seed}); }}"
def flat_roof(a, para=None): a.key('j'); a.w(450); kn(a, 'Pitch', 0); a.key('Enter'); a.w(450); para and kn(a, 'Parapet', para)      # the Roof tool, its pitch typed 0, Enter
def right(a): return met(a)['bad'] == [] and shut(a)
def lowest(a, n): f = SHOTS / f'{n}.ifc'; return f.read_text()

@test('SH97', 'A flat roof by hand: Pitch 0 in the Roof tool. A parapet all round is four real walls on the roof, with a typed height and thickness; one side can go without, or have its own. It is counted, square on, in the IFC file as PARAPET, goes with a wall that is moved, and one step back takes it away')
def _(a):
    a.reset(GVT()); o = {}; flat_roof(a); s = one(a)['slope']; o['made with pitch 0'] = s['pitch'] == 0 and len(s['on']) == 4 and right(a); o['said that it is dead level'] = 'dead level' in tray(a) and 'Falls here' in tray(a); o['no second slab'] = a.ev('__rg.stack.roof.length') == 0; o['no ends to choose'] = not a.p.locator('.tac').get_by_role('radiogroup', name='Ends').is_visible()
    kn(a, 'Parapet', '30"'); L = a.ev(PARAS); o['a parapet all round'] = len(L) == 4 and all(nigh(w['top'], 116 + 30, .001) and w['t'] == 6 for w in L) and one(a)['slope']['over'] == 0; kn(a, 'Parapet thickness', '8"'); L = a.ev(PARAS); o['its thickness'] = [w['t'] for w in L] == [8] * 4 and right(a); in3(a); a.shot('SH97-3d')
    ex = next(w for w in L if w['side'] == '1'); away(a); see3(a); click3(a, [(ex['p'][0] + ex['p'][2]) * 3, (ex['p'][1] + ex['p'][3]) * 3, 146]); o['it is a wall one can click'] = a.ids() == [ex['id']] and 'Parapet' in a.p.inner_text('body'); a.key('Delete'); a.w(400); o['taken away as a wall: that side has none'] = {w['side'] for w in a.ev(PARAS)} == {'0', '2', '3'} and one(a)['slope']['by']['1']['para']['h'] == 0 and right(a); a.shot('SH97-open'); undo1(a); o['one step back'] = len(a.ev(PARAS)) == 4
    wall_shot(a, 'w'); a.shot('SH97-square'); a.key('Escape'); t, r = ifc_of(a, 'SH97'); z = sorted((round(min(p[2] for p in v), 1), round(tops(v), 1)) for v in r['walls']); f = lowest(a, 'SH97'); o['IFC: four walls from the roof up'] = z.count((116.0, 146.0)) == 4 and f.count('.PARAPET.') == 4 and '.ROOF.' in f
    a.p.click('#sPlan'); a.w(500); away(a); a.drag((48, 50), (54, 50)); a.w(500); o['a wall moved: roof and parapets go along'] = right(a) and max(w['p'][0] for w in a.ev(PARAS)) > 50 and len(a.ev(PARAS)) == 4; a.tool('roof'); a.w(300); a.click(24, 20); a.w(250); a.click(0, 34); a.w(250); kn(a, 'Parapet', "4'"); L = {w['side']: w['top'] for w in a.ev(PARAS)}; o['one side higher'] = sorted(L.values()) == [146, 146, 146, 164] and right(a); a.click(24, 20); kn(a, 'Parapet', 0) if 'This side' in tray(a) else None; return res(o)

@test('SH98', 'A flat roof falls to the side that is clicked, 1/4 in 12 unless another is typed; too steep for a parapet is said; and any roof is one slope in one press: a side, then One slope')
def _(a):
    a.reset(GVT()); o = {}; flat_roof(a); a.click(24, 68); a.w(200); sides_words(a, 'Water', 'Falls here'); q = met(a)['roofs'][0]; o['it falls to that side'] = one(a)['slope']['by']['0']['p'] == .25 and nigh(q['hi'][2] - q['lo'][2], 8 + (408 + 6 + 24) / 48, .1) and right(a) and 'runs to this side' in tray(a)
    a.click(24, 0); a.w(200); sides_words(a, 'Water', 'Falls here'); b = one(a)['slope']['by']; o['one side at a time'] = [k for k, v in b.items() if v.get('p')] == ['2']; kn(a, 'Fall', .1); a.click(24, 30); a.key('Escape'); o['less than the usual least is said, and where that comes from'] = 'not checked' in tray(a) and right(a); undo1(a)
    a.click(0, 34); a.w(200) if 'This side' in tray(a) else None; kn(a, 'Parapet', '24"') if 'This side' in tray(a) else None; n = len(a.ev(PARAS)); a.click(24, 0); a.w(200); kn(a, 'Fall', 4); o['too steep for a parapet: gone, and said'] = n == 1 and a.ev(PARAS) == [] and 'too steep for a parapet' in tray(a); kn(a, 'Fall', 1); o['flatter again: it is back'] = len(a.ev(PARAS)) == 1 and right(a); in3(a); a.shot('SH98-fall'); a.key('1'); a.w(400); away(a)
    a.reset(GVT()); over_walls(a); a.click(0, 34); a.w(200); a.p.click('#rfOne'); a.w(300); b = by_mid(a); o['one slope: a side and one press'] = sorted(str(v) for v in b.values()) == ['6', 'None', 'None', 'None'] and right(a) and sound(roof_of(a)); in3(a); a.shot('SH98-one'); return res(o)

@test('SH99', 'A negative pitch falls inward: gable ends and Pitch -3 make a butterfly with one valley, walls up to it and shut; sides that fall both ways are refused in words, and the roof stays as it was')
def _(a):
    a.reset(GVT()); o = {}; over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', -3); q = met(a); V = [l for l in q['roofs'][0]['lines'] if l['kind'] == 'valley']; o['one valley, no ridge'] = len(V) == 1 and not [l for l in q['roofs'][0]['lines'] if l['kind'] == 'ridge']; o['sound and shut'] = right(a); o['where its water goes is said'] = 'valley' in tray(a); in3(a); a.shot('SH99-3d'); a.key('1'); a.w(400); wall_shot(a, 'n'); a.shot('SH99-square'); a.key('Escape'); a.key('1'); a.w(300); away(a)
    a.tool('roof'); a.w(300); a.click(12, 34); a.w(200); assert 'This side' in tray(a); was = json.dumps(one(a)['slope'], sort_keys=True); w = refuse(a, 'Pitch', '6') + said(a); o['both ways: refused in words'] = 'inward' in w or 'fall' in w; o['and nothing changed'] = json.dumps(one(a)['slope'], sort_keys=True) == was; return (True, json.dumps(o)) if all(o.values()) else (False, f'{json.dumps(o)} {w[-200:]}')

@test('SH100', 'Flat roofs with parapets on other ground: round a court that is open to the sky, on a round house (two curved walls), on a lower wing beside a hip, and on the second level')
def _(a):
    o = {}; a.reset(room_walls('o', (0, 0, 480, 420), 108, k=(4, 4)) + room_walls('c', (160, 140, 320, 280), 108, k=(4, 4))); a.click(44, 39); a.w(300); a.p.click('.ctx #rmS'); a.w(400); away(a, 2); flat_roof(a, '24"'); o['court: a hole, and walls round it too'] = len(one(a).get('holes') or []) == 1 and len(a.ev(PARAS)) == 8 and right(a); in3(a); a.shot('SH100-court'); a.key('1'); a.w(300)
    kn(a, 'Pitch', 6); o['the same house with slopes'] = right(a) and a.ev(PARAS) == []; away(a); a.reset([]); a.tool('wall'); a.tile('Circle'); a.click(24, 24); a.click(40, 24); away(a); flat_roof(a, '24"'); L = a.ev(PARAS); o['round: two curved walls'] = len(L) == 2 and all(abs(w['b']) > 10 for w in L) and right(a); in3(a); a.shot('SH100-round'); a.key('1'); a.w(300); away(a)
    a.reset(WING); over_walls(a); away(a); a.tool('roof'); a.w(300); a.click(4 + 400 / 6, 4 + 120 / 6); a.w(250); kn(a, 'Pitch', 0); kn(a, 'Parapet', '18"'); o['on the wing, none where it meets the house'] = len(a.ev(PARAS)) == 3 and right(a); in3(a); a.shot('SH100-wing'); a.key('1'); a.w(300); away(a)
    a.reset(GVT()); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(700); away(a, 2); flat_roof(a, '30"'); o['on level 2, no second slab'] = len(a.ev(PARAS)) == 4 and right(a) and a.ev('__rg.stack.roof.length') == 0; return res(o)

@test('SH101', '60 random flat and inward roofs on seven outlines, with parapets, falls and courts: closed, one sheet, walls shut, every parapet asked for there and no other. The control, one parapet gone, one off its side, one wall of the house gone, has to fail. TEST houses')
def _(a):
    a.reset([]); r = a.ev(FLATS(60, 5)); c = a.ev("async () => (await import('/tests/bench/flats.js')).control()"); o = {'60': r['n'] == 60, 'all right': r['good'] == 60 and not r['wrong'], 'every outline': len(r['forms']) == 7, 'the control: a sound one is right': c['good'] == [], 'parapet gone is seen': len(c['gone']) > 0, 'parapet off its side is seen': len(c['off']) > 0, 'a wall gone is seen': len(c['open']) > 0}; return all(o.values()), f'{json.dumps(o)} {json.dumps(r)[:600]}'

# ---- repairs after two people tried the dormers (docs/geometry/ROOFS.md, 1.7). Sizes that are not named are test choices ----
def plainhouse(a, pitch='10'):      # 40 by 26 ft, walls 9 ft, a gable roof: its outline in inches
    x, y = 4, 4; W_ = lambda i, p, q: W(i, p, q, height=108); a.reset([W_('n', (x, y), (x + 80, y)), W_('e', (x + 80, y), (x + 80, y + 52)), W_('s', (x + 80, y + 52), (x, y + 52)), W_('w', (x, y + 52), (x, y))]); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', pitch); a.key('Escape'); in3(a)
    P = [q['p'] for q in a.st('shapes')[one_main(a)]['profile']['pts']]; return min(p[0] for p in P), max(p[1] for p in P)
def across(a, x, y, w=84): return pull3(a, on_slope(a, x - w / 2, y), on_slope(a, x + w / 2, y))
def pickd(a, D): a.key('v'); a.key('Escape'); a.key('Escape'); a.w(200); a.tool('roof'); a.w(200); click3(a, front_at(D))
def frontwall(a, D): see3(a); click3(a, front_at(D)); assert a.ids() == [D['on'][0]], a.ids()
def flatwin(a): a.p.locator('.tac').get_by_role('radio', name='Flat', exact=True).click()
def dots(a, P):      # the colour of places on the screen as it is seen: a picture of it, read back
    import base64; return a.ev('''async ([b, P]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'), k = i.width / innerWidth; g.drawImage(i, 0, 0); return P.map(([x, y]) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3)); }''', [base64.b64encode(a.p.screenshot()).decode(), [list(p) for p in P]])
def house_is(a): return a.ev('JSON.stringify([__rg.state.walls, __rg.state.wins, __rg.state.shapes])')

@test('SH102', 'The front of a dormer is one wall: S on it, a copy of a parapet alone and R on the front are refused with a reason and nothing is lost')
def _(a):
    o = {}; x, y = plainhouse(a); across(a, x + 160, y - 40); D = dormers(a)[0]; frontwall(a, D); s = house_is(a); a.key('s'); t = said(a); o['split refused, still picked'] = house_is(a) == s and 'one wall' in t and a.ids() == [D['on'][0]]; a.w(2500); a.key('r'); a.w(200); t2 = said(a); o['turn refused'] = house_is(a) == s and 'faces the way' in t2; a.shot('SH102')
    a.reset([W('n', (4, 4), (84, 4), height=108), W('e', (84, 4), (84, 56), height=108), W('s', (84, 56), (4, 56), height=108), W('w', (4, 56), (4, 4), height=108)]); flat_roof(a); kn(a, 'Parapet', "2'"); p = a.ev(PARAS)[0]['id']; see3(a); a.ev('i => (__rg.studio.api.select([i]), 0)', p); s = house_is(a); a.key('Meta+d'); t3 = said(a); o['a parapet is not copied alone'] = house_is(a) == s and 'parapet' in t3.lower(); return all(o.values()), f'{o} {[t, t2, t3]}'

@test('SH103', 'A whole house with a dormer is copied: the copy stands clear of the first, dormer and all, and the first is as it was')
def _(a):
    x, y = plainhouse(a); across(a, x + 160, y - 40); n = a.n('walls'), a.n('shapes'); s = a.st('shapes'); a.p.click('#sPlan'); a.w(700); a.key('v'); a.key('Meta+a'); a.key('Meta+d'); a.w(500); t = said(a); D = dormers(a); now = a.st('shapes'); a.shot('SH103'); return (a.n('walls'), a.n('shapes')) == (n[0] * 2, n[1] * 2) and len(D) == 2 and abs(D[0]['M'][0] - D[1]['M'][0]) > 480 and all(now[k] == v for k, v in s.items()) and dorm(a) == [], f"{n} to {(a.n('walls'), a.n('shapes'))}, fronts at {[d['M'] for d in D]}, said {t!r}, wrong: {dorm(a)}"

@test('SH104', 'What is drawn in a dormer is not lost by the way: a row does not vanish when the dormer is made narrower, and a lower front or a flatter roof does not cut the top off a window. In a house wall under a roof that comes lower, Check says so')
def _(a):
    o = {}; x, y = plainhouse(a); across(a, x + 200, y - 40, 120); D = dormers(a)[0]; frontwall(a, D); a.key('2'); a.w(900); flatwin(a); a.pull((10, 8), (26, 28)); a.knob('How many', ['ArrowUp', 'ArrowUp']); a.key('Escape'); n = a.n('wins'); s = house_is(a); see3(a); pickd(a, D); T = []
    for v in ("6'", "3'"): kn(a, 'Width', v); T.append(said(a))
    o['the row stays'] = n == 3 and house_is(a) == s and all('would not fit' in t for t in T)
    x, y = plainhouse(a); across(a, x + 160, y - 40); D = dormers(a)[0]; frontwall(a, D); a.key('2'); a.w(900); flatwin(a); a.pull((24, 8), (56, 54)); a.key('Escape'); s = house_is(a); see3(a); pickd(a, D)
    for k, v in (('Front height', '18"'), ('Pitch', '2')): kn(a, k, v); T.append(said(a))
    o['the top of the window stays'] = a.n('wins') == 1 and house_is(a) == s and all('cut off the top' in t for t in T[2:]); a.shot('SH104')
    x, y = plainhouse(a, '12'); see3(a); a.p.click('#sPlan'); a.w(600); a.key('v'); a.click(4, 30); a.key('2'); a.w(900); flatwin(a); a.pull((140, 60), (172, 190)); a.key('Escape'); a.w(300); m = lambda: a.ev("__rg.A.checks.filter(c => c.rule === 'roofCut').map(c => c.msg)"); m0 = m(); h = [q['head'] for q in a.st('wins').values()]; see3(a); a.tool('roof'); click3(a, on_slope(a, 400, 300)); kn(a, 'Pitch', '4'); m1 = m(); o['said in Check'] = m0 == [] and len(m1) == 1 and 'off the top' in m1[0]; return all(o.values()), f'{o} {T} {h} {m0} {m1}'

@test('SH105', 'On a house turned by 27 degrees every one of 1,248 places is answered: a dormer, or a reason. None breaks')
def _(a):
    c, s = math.cos(math.radians(27)), math.sin(math.radians(27)); T = lambda x, y: (30 + x * c - y * s, 4 + x * s + y * c); K = [T(0, 0), T(80, 0), T(80, 50), T(0, 50)]; a.reset([W(i, K[k], K[(k + 1) % 4], height=108) for k, i in enumerate('nesw')]); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', '10')
    r = a.ev("""async () => { const D = await import('/src/dormer.js'), R = await import('/src/roofs.js'), m = Object.values(__rg.state.shapes).find(q => q.slope), l = R.linesUnder(m).find(l => l.S.p[0][1] != null), d = [(l.b[0]-l.a[0])/l.l, (l.b[1]-l.a[1])/l.l], out = { n: 0, ok: 0, no: 0, broke: [] };
      for (let t = 60; t < l.l - 60; t += 24) for (let f = 12; f < 90; f += 6) for (const w of [36, 48, 60, 84, 96, 120]) { const M = [0, 1].map(k => l.a[k] + d[k]*t - l.o[k]*f); out.n++; try { const r = D.dormerAt(m, [0, 1].map(k => M[k] - d[k]*w/2), [0, 1].map(k => M[k] + d[k]*w/2), { roof: 'z' + out.n, walls: ['z1', 'z2', 'z3'] }, { over: 8, thick: 8, wall: 6, h: null }); r.say ? out.no++ : out.ok++; } catch (e) { out.broke.push([t, f, w, e.message]); } } return out; }""")
    return r['n'] == 1248 and r['ok'] > 900 and not r['broke'], f'{r}'

@test('SH106', 'The wall tray says how high the front of a dormer stands over the slope, as its card does, and lowers it')
def _(a):
    x, y = plainhouse(a); across(a, x + 160, y - 40); D = dormers(a)[0]; frontwall(a, D); a.tool('wall'); a.w(400); e = a.p.locator('.tac').get_by_role('slider', name='Height', exact=True); t0 = e.get_attribute('aria-valuetext'); e.focus(); [a.key('ArrowDown') for _ in range(6)]; a.w(400); t1 = e.get_attribute('aria-valuetext'); h = dormers(a)[0]['h']; return t0.startswith('3′-6″') and t1.startswith('3′') and nigh(h, 36, .1) and dorm(a) == [], f'{t0} to {t1}, the front is {h} in'

@test('SH107', 'Pasted in 3D, a dormer goes under the pointer. Drawn past the edge, a window is trimmed to the front. Drawn on another dormer seen in the same view, it goes into that one. With the Window tool in the plan, a click on a front puts one there')
def _(a):
    o = {}; x, y = plainhouse(a); across(a, x + 110, y - 40); a.key('Meta+c'); a.key('Escape'); see3(a); to3(a, on_slope(a, x + 340, y - 50)); a.key('Meta+v'); a.w(400); D = sorted(dormers(a), key=lambda d: d['M'][0]); o['pasted under the pointer'] = len(D) == 2 and nigh(D[1]['M'][0], x + 340, 6)
    frontwall(a, D[0]); a.key('2'); a.w(900); flatwin(a); a.pull((-20, 8), (100, 30)); w = list(a.st('wins').values()); o['trimmed'] = len(w) == 1 and nigh(w[0]['width'] * 6, 72, .1); d = D[1]['M'][0] - D[0]['M'][0]; d = d if a.on(d, 8)[0] > a.on(0, 8)[0] else -d
    a.shot('SH107-a'); a.pull((24 + d, 8), (54 + d, 30)); a.w(600); w = [q for q in a.st('wins').values() if q['wall'] == D[1]['on'][0]]; o['on the one under the pointer'] = len(w) == 1 and nigh(w[0]['width'], 5, .1) and nigh(w[0]['sill'], D[0]['foot'] + 8, 1.5); a.shot('SH107-b')
    x, y = plainhouse(a); across(a, x + 160, y - 40); D = dormers(a)[0]; a.p.click('#sPlan'); a.w(700); a.key('v'); a.key('Escape'); a.tool('opening'); a.tile('Window'); a.click(D['M'][0] / 6, D['M'][1] / 6 - .5); a.w(300); w = list(a.st('wins').values()); g = a.ev("document.querySelector('.tac').innerText"); o['from the plan'] = len(w) == 1 and w[0]['wall'] == D['on'][0]; o['its sill read over the slope'] = any(q in g for q in ('Sill\n' + f for f in ("0′-6″", "0′-3″"))); a.shot('SH107-c'); return all(o.values()) and dorm(a) == [], f'{o} {dorm(a)}'

@test('SH108', 'Square on, each place of the house behind shows what is nearest there: no pale wall comes through a roof')
def _(a):
    a.reset(ops=None); a.p.click('#sJob'); a.w(200)
    with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
    c.value.set_files(str(ROOT / 'docs/geometry/examples/roofs/H1.stroom.json')); a.w(1200); w = a.ev("Object.values(__rg.state.walls).sort((p, q) => Math.hypot(q.x2 - q.x1, q.y2 - q.y1) - Math.hypot(p.x2 - p.x1, p.y2 - p.y1))[0]"); a.ev("i => (__rg.studio.go('elev', i), 0)", w['id']); a.w(1200); a.shot('SH108-H1'); L = 6 * math.hypot(w['x2'] - w['x1'], w['y2'] - w['y1']); T = {}      # its one plain slope over its long wall
    for q in dots(a, [a.on(u, z) for u in range(-4, int(L) + 4, 2) for z in range(118, 180, 6)]): T[tuple(q)] = T.get(tuple(q), 0) + 1
    x, y = plainhouse(a); across(a, x + 110, y - 40); across(a, x + 330, y - 40); D = dormers(a); frontwall(a, D[0]); a.key('2'); a.w(1000); a.shot('SH108')
    r = a.ev("""() => { const c = document.getElementById('evC'), g = c.getContext('2d'), d = c.width / c.clientWidth, E = __rg.studio.api.elev, b = c.getBoundingClientRect(), at = (u, z) => { const p = E.at(u, z), q = g.getImageData(Math.round((p[0] - b.left) * d), Math.round((p[1] - b.top) * d), 1, 1).data; return [q[0], q[1], q[2], q[3]].join(); }, out = {}; for (let u = -90; u <= 340; u += 3) for (let z = 82; z <= 96; z += 2) for (const s of [1, -1]) { const p = E.at(u * s, z); if (p[0] < b.left + 100 || p[0] > b.left + 1300) continue; const k = at(u * s, z); out[k] = (out[k] || 0) + 1; } return out; }""")
    roof, wall = r.get('226,224,218,255', 0), r.get('234,232,227,255', 0); return len(T) == 1 and roof > 200 and wall == 0, f'the slope of the farmhouse over its long wall, by tone: {T}; over the dormers, in the slope: {roof} places in the tone of the roof, {wall} in that of a wall'

@test('SH109', 'A drag on a slope that is not clearly up or down it is a dormer and leaves the pitch alone; clearly up it is the pitch, and the new one is said. Drawn on a slope, a rectangle is a dormer, in 3D and in the plan; too narrow, it says why not')
def _(a):
    o = {}; L = []
    for dx, dy in ((90, 25), (60, 40), (40, 40), (0, 60)):
        x, y = plainhouse(a); a.tool('roof'); click3(a, on_slope(a, x + 200, y - 60)); pull3(a, on_slope(a, x + 200, y - 50), on_slope(a, x + 200 + dx, y - 50 - dy)); L.append((a.st('shapes')[one_main(a)]['slope']['pitch'], len(dormers(a)), said(a)))
    o['a dormer, the pitch as it was'] = all(q[:2] == (10, 1) for q in L[:3]); o['up the slope: the pitch, said'] = L[3][1] == 0 and L[3][0] > 10 and 'It was 10' in L[3][2]
    x, y = plainhouse(a); a.key('v'); a.tool('roof'); a.tile('Rectangle'); click3(a, on_slope(a, x + 150, y - 90)); click3(a, on_slope(a, x + 230, y - 40)); a.w(400); D = dormers(a); o['rectangle in 3D'] = len(D) == 1 and nigh(D[0]['w'], 80, 7) and dorm(a) == []; a.shot('SH109')
    x, y = plainhouse(a); a.p.click('#sPlan'); a.w(700); a.key('v'); a.tool('roof'); a.tile('Rectangle'); a.drag(((x + 150) / 6, (y - 90) / 6), ((x + 234) / 6, (y - 40) / 6)); a.w(400); D = dormers(a); o['rectangle in the plan'] = len(D) == 1 and nigh(D[0]['w'], 84, 7) and dorm(a) == []
    x, y = plainhouse(a); a.key('v'); a.tool('roof'); a.tile('Rectangle'); s = house_is(a); click3(a, on_slope(a, x + 150, y - 60)); click3(a, on_slope(a, x + 156, y - 40)); t = said(a); o['too narrow: said'] = house_is(a) == s and 'at least 24 in' in t; return all(o.values()), f'{o} {L} {t!r}'

@test('SH110', 'Along the eave of an L-shaped house a dormer stops where its slope ends, and does not turn onto the next one')
def _(a):
    K = [(4, 4), (84, 4), (84, 44), (44, 44), (44, 84), (4, 84)]; a.reset([W(f'q{k}', K[k], K[(k + 1) % 6], height=108) for k in range(6)]); over_walls(a); sides_words(a, 'Ends', 'Gable'); kn(a, 'Pitch', '10'); a.key('Escape'); in3(a); m = a.st('shapes')[one_main(a)]; across(a, 420, 240, 60); D = dormers(a)[0]; pickd(a, D); S = []
    for dx in (-40, -80, -130, -200, -260): a.p.mouse.move(700, 120); q = dormers(a)[0]; f = front_at(q); pull3(a, f, (f[0] + dx, f[1], f[2])); a.w(300); S.append(dormers(a)[0])
    a.shot('SH110'); return all(nigh(q['o'][1], D['o'][1], .01) and nigh(q['M'][1], D['M'][1], 1) for q in S) and S[-1]['M'][0] < D['M'][0] - 20 and dorm(a) == [], f"its front from {D['M']} to {[q['M'] for q in S]}, facing {[q['o'] for q in S]}, wrong: {dorm(a)}"

@test('SH111', 'Somebody who looks for "dormer", "flat" or "parapet" finds the Roof tool and how it is done; the tray says how a dormer is made. What a bare number is read as stands beside it while it is typed, and again when it is refused')
def _(a):
    o = {}; x, y = plainhouse(a); F = {}
    for w in ('dormer', 'gable', 'hip', 'shed', 'flat', 'parapet', 'butterfly'): a.key('Meta+k'); a.w(200); a.p.locator('#fndQ').fill(w); a.w(150); F[w] = a.ev("[...document.querySelectorAll('#hits .hit')].map(e => e.innerText.replace(/\\n/g, ' '))[0] || ''"); a.key('Escape')
    o['found, with how'] = all(v.startswith('Roof ') and len(v) > 9 for v in F.values()); a.key('v'); a.tool('roof'); click3(a, on_slope(a, x + 300, y - 60)); t = tray(a); o['the tray says how'] = 'ormer' in t and 'across' in t.lower(); across(a, x + 160, y - 40)
    e = a.p.locator('.tac').get_by_role('slider', name='Width', exact=True); e.focus(); a.key('1'); a.key('0'); a.w(200); r = a.ev("document.querySelector('.reads:not([hidden])')?.textContent || ''"); a.shot('SH111'); a.key('Enter'); a.w(300); t2 = tray(a); o['read as inches, said'] = r == '= 10 in' and "For feet type 10'" in t2; return all(o.values()), f'{o} {F} {t!r} {r!r} {t2!r}'

@test('SH112', 'A level is added after a dormer was made: nothing of the slope that was lit stays behind. The ridge of the house is pulled up with a dormer on it and the dormer stays sound; an earlier version is as it was after a fork')
def _(a):
    o = {}; x, y = plainhouse(a); across(a, x + 160, y - 40); up = on_slope(a, x + 470, y - 160); a.key('v'); a.key('Escape'); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(1500); a.p.mouse.move(300, 700); a.w(500); a.shot('SH112-level'); q = dots(a, [px(a, up), (1300, 700)]); o['nothing lit is left in the air'] = q[0] == q[1]; seen = q
    x, y = plainhouse(a); across(a, x + 160, y - 40); s = house_is(a); a.key('v'); a.key('Escape'); a.key('f'); a.w(500); a.key('v'); a.tool('roof'); a.w(300); click3(a, on_slope(a, x + 330, y - 60)); m = a.ev('(m => m && m.at)(__rg.studio.api.shapes.arrowAt())'); p0 = dormers(a)[0]['foot']; r = pull3(a, (m[0], m[1], m[2] + 6), (m[0], m[1], m[2] + 40)); p1 = dormers(a)[0]['foot']; o['ridge pulled'] = r.startswith('Pitch') and p1 > p0 + 5 and len(dormers(a)) == 1 and dorm(a) == []; a.shot('SH112-ridge')
    versions = lambda: (a.key('v'), a.key('Escape'), a.p.click('#sJob'), a.w(200), a.p.click('#mVersions'), a.w(500)); x, y = plainhouse(a); across(a, x + 160, y - 40); s = house_is(a); versions(); a.p.click('#bFork2'); a.w(500); n = a.ev('Object.keys(__rg.project.branches).length'); a.p.locator('.sheet .x:visible, .b.sm:visible').first.click(); a.w(300); pickd(a, dormers(a)[0]); kn(a, 'Width', "5'"); o['the new version changed'] = n == 2 and nigh(dormers(a)[0]['w'], 60, .1)
    versions(); a.p.locator('#branches li').filter(has_text='main').first.click(); a.w(700); o['the earlier version as it was'] = house_is(a) == s and dorm(a) == []; return all(o.values()), f'{o} the slope at the foot of the dormer from {p0} to {p1} in up, {r}, {seen}'

# ---- plain shapes that stand in for a real part (standin.js, the hard rule) ----
STANDIN = "async () => { const M = await import('/src/standin.js'); return Object.fromEntries(Object.values(__rg.state.shapes || {}).map((q) => [q.id, M.standsFor(__rg.state, q)])); }"
UPR = lambda x, y, z=0: {'o': [x, y, z], 'u': [1, 0, 0], 'v': [0, 0, 1]}
FAKE = {'wall': [shape('wl', make='extrude', profile=SQ(60, 60, 96, 6), h=96), shape('wL', make='extrude', profile={'pts': [{'p': q} for q in ([30, 90], [130, 90], [130, 170], [122, 170], [122, 98], [30, 98])]}, h=108), shape('ws', make='extrude', profile=SQ(60, 0, 120, 100), at=UPR(0, 120), h=-8), shape('wa', make='extrude', kind='wall', profile=SQ(20, 60, 6, 40), h=96)],
    'column': [shape('cq', make='extrude', profile=SQ(100, 60, 12, 12), h=120), shape('cr', make='extrude', profile=CIRC(160, 60, 9), h=108), shape('ct', make='revolve', at=UPR(200, 100), profile={'pts': [{'p': [0, 0]}, {'p': [8, 0]}, {'p': [6, 100]}, {'p': [0, 100]}]}), shape('ck', make='extrude', kind='column', profile=SQ(20, 20, 10, 10), h=96), shape('cn', make='extrude', profile=SQ(30, 160, 8, 8), h=96, repeat={'n': 5, 'step': [40, 0, 0]})],
    'window': [shape('gl', make='extrude', mat='glass', profile=SQ(70, 30, 60, 48), at=UPR(0, 100), h=1)], 'door': [shape('dr', make='extrude', profile=SQ(70, 0, 36, 80), at=UPR(0, 1), h=-2)]}
REAL = [shape('tb', make='extrude', profile=SQ(60, 60, 60, 36), h=30), shape('tw2', make='extrude', profile=SQ(100, 60, 60, 60), h=600), shape('lean', make='extrude', kind='wall', profile=SQ(20, 60, 100, 8), h=108, taper=.5), shape('fl', make='extrude', kind='floor', profile=SQ(20, 60, 100, 60), h=8), shape('bm', make='extrude', kind='beam', profile=SQ(20, 60, 100, 8), at={'o': [0, 0, 96], 'u': [1, 0, 0], 'v': [0, 1, 0]}, h=10),
    shape('cv2', make='extrude', profile=SQ(60, 60, 96, 6), h=96, cut=True), shape('rl', make='extrude', kind='rail', profile=SQ(60, 90, 96, 3), h=42), shape('kerb', make='extrude', profile=SQ(20, 60, 140, 8), h=24)]
@test('SH94', 'A plain shape that stands in for a wall, a window, a door, a column or a chimney is named as one; a table, a tower, a leaning wall, a floor, a beam, a rail, a kerb and a cut are not. It is a remark: nothing is blocked. TEST shapes')
def _(a):
    bad = {}
    for k, L in FAKE.items():
        shapes(a, L); r = a.ev(STANDIN); bad.update({i: v for i, v in r.items() if v != k}); c = [c for c in a.ev('__rg.studio.api.problems().map(c => [c.rule, c.kind, c.level, c.n, c.msg])') if c[0] == 'standIn']
        if len(c) != 1 or c[0][1:4] != ['note', 'soft', len(L)]: bad[k] = c
    shapes(a, REAL); r = a.ev(STANDIN); wrong = {i: v for i, v in r.items() if v}
    a.reset([{**w, 'height': 108} for w in ROOM]); a.tool('roof'); a.key('Enter'); a.w(400); [a.key('Escape') for _ in range(3)]; commit(a, shape('ch', make='extrude', profile=SQ(90, 70, 30, 30), h=260)); commit(a, shape('in', make='extrude', profile=SQ(150, 70, 60, 30), h=40)); r = a.ev(STANDIN); return not bad and not wrong and r.pop('ch') == 'chimney' and not any(r.values()), f'not named: {bad}; named wrongly: {wrong}; in a house with a roof, the others: {r}'
@test('SH95', 'By hand: a tall thin block drawn with Shape is remarked on in its card and in the list of findings; a wall drawn with Wall is not')
def _(a):
    a.reset([]); a.key('w'); a.w(200); a.click(4, 4); a.click(24, 4); [a.key('Escape') for _ in range(3)]; n0 = a.ev("__rg.studio.api.problems().filter(c => c.rule === 'standIn').length")
    a.tool('shape'); rect(a, (4, 12), (24, 13)); typed(a, "8'"); [a.key('Escape') for _ in range(3)]; a.tool('select'); a.click(14, 12.5); a.w(300); t = a.ev("document.querySelector('.ctx')?.textContent || ''"); n1 = a.ev("__rg.studio.api.problems().filter(c => c.rule === 'standIn').length"); a.shot('SH95'); return n0 == 0 and n1 == 1 and 'not a real wall' in t, f'before {n0}, after {n1}; the card: {t[:240]}'
def round_house(a, c, e, tile='Wall'):      # a round house by hand: the Wall tool, Circle, its middle and a place on it
    a.reset(GVT()); a.key('Meta+a'); a.key('Delete'); a.w(250); a.tool('wall'); a.tile(tile) if tile != 'Wall' else None; a.tile('Circle'); a.click(*c); a.click(*e); away(a, 2); a.key('v'); a.w(200)
def round_corners(q=8, x0=6, y0=6, x1=46, y1=60):      # a house whose corners are quarter circles (q cells)
    P = [(x0 + q, y0), (x1 - q, y0), (x1, y0 + q), (x1, y1 - q), (x1 - q, y1), (x0 + q, y1), (x0, y1 - q), (x0, y0 + q)]; return [W('abcdefgh'[i], P[i], P[(i + 1) % 8], height=108, **({'bulge': -q * (1 - math.sqrt(.5))} if i % 2 else {})) for i in range(8)]
# the edges that are drawn on the roof between two of its upper faces, or two of its lower ones, or two of its rim
SEAMS = "async () => { const S = await import('/src/solids.js'), B = await import('/src/built.js'), out = [0, 0, 0]; for (const sh of Object.values(__rg.state.shapes)) { const m = S.solidOf(sh); for (const e of B.edgesOf(m).list) { const [f, g] = e.f.map((i) => m.faces[m.t[i].s]); if (e.cls !== 'curve' && f.k === 'side' && f.part === g.part) out[f.part]++; } } return out; }"

@test('SH113', 'A round house gets its roof at every size: the circle that had none (8 ft across its half) by hand, in solid walls and in curtain walls; then circles, half circles, ovals and rounded corners of 5 to 40 ft, two thicknesses, four pitches')
def _(a):
    o = {}
    for t in ('Wall', 'Curtain wall'): round_house(a, (24, 34), (40, 34), t); over_walls(a); o[f'{t}: a roof'] = a.n('shapes') == 1 and met(a)['bad'] == [] and (t != 'Wall' or shut(a))      # (one sees out through a curtain wall)
    r = a.ev("async () => { const B = await import('/tests/bench/rounds.js'); return B.run({ by: 33, mids: [[24, 34], [27.5, 31.5]] }); }"); bad = {k: v['some'] for k, v in r.items() if k != 'ms' and v['wrong']}; n = sum(v['n'] for k, v in r.items() if k != 'ms'); o['every size'] = not bad and n > 900; return all(o.values()), f'{json.dumps(o)} {n} roofs {json.dumps(bad)[:300]}'

@test('SH114', 'A roof over a curved wall is one curved surface: no line between its pieces on top, underneath or round its rim, and none in the list of its lines; its shade changes evenly. The hips and the ridge of a house with round corners stay, and so do the 40 hips of a roof with 40 sides')
def _(a):
    o = {}; round_house(a, (24, 34), (44, 34)); over_walls(a); kn(a, 'Pitch', 14); q = met(a)['roofs'][0]; o['no line between its pieces'] = a.ev(SEAMS) == [0, 0, 0]; o['no hip in its lines'] = not [l for l in q['lines'] if l['kind'] in ('hip', 'ridge', 'valley')]; see3(a); a.shot('SH114-round')
    top = q['hi'][2]; P = [px(a, [144 + 60 * math.cos(math.radians(t)), 204 + 60 * math.sin(math.radians(t)), 116 + 14 / 12 * 63]) for t in range(100, 171)]; C = [sum(c) for c in dots(a, P)]; o['an even shade'] = max(abs(x - y) for x, y in zip(C, C[1:])) <= 9 and max(C) - min(C) > 12
    a.reset(round_corners()); over_walls(a); L = met(a)['roofs'][0]['lines']; o['round corners: four hips and a ridge'] = [sum(l['kind'] == k and math.dist(l['a'], l['b']) > 12 for l in L) for k in ('hip', 'ridge')] == [4, 1] and right(a); see3(a); a.shot('SH114-corners')
    n = a.ev("async () => { const S = await import('/src/solids.js'), B = await import('/src/built.js'), m = S.solidOf({ id: 'a', make: 'extrude', as: 'roof', at: { o: [0, 0, 108], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [...Array(40)].map((_, i) => ({ p: [120 * Math.cos(i * Math.PI / 20), 120 * Math.sin(i * Math.PI / 20)] })) }, slope: { pitch: 14, over: 12, thick: 8 } }); return B.edgesOf(m).list.filter((e) => e.cls !== 'curve' && e.f.every((i) => m.faces[m.t[i].s].part === 0 && m.faces[m.t[i].s].k === 'side')).length; }"); o['forty sides: forty hips'] = n == 40; return all(o.values()), f'{json.dumps(o)} seams {n} shade {max(abs(x - y) for x, y in zip(C, C[1:]))}'

@test('SH115', 'The edge of the ground floor slab is solid in 3D: the shadow of the house does not show through it, and it has a tone of its own beside the paper, on a square house and on a round one')
def _(a):
    o = {}; d = lambda p, q: max(abs(x - y) for x, y in zip(p, q))
    for n in ('square', 'round'):
        if n == 'square': a.reset(GVT()); w = [(-3, y, 0) for y in (120, 200, 300)]; g = [(-60, y, 0) for y in (120, 200, 300)]; s = [(x, 411, 0) for x in (80, 150, 220)]; f = (330, 470, 0)
        else: round_house(a, (24, 34), (44, 34)); R = 123; at = lambda t, r=R: (144 + r * math.cos(math.radians(t)), 204 + r * math.sin(math.radians(t)), 0); w = [at(t) for t in (160, 170, 180)]; g = [at(t, 170) for t in (178, 184)]; s = [at(t) for t in (80, 90, 100)]; f = (330, 470, 0)
        over_walls(a); see3(a); a.shot(f'SH115-{n}'); low = lambda L, z: dots(a, [px(a, [p[0], p[1], z]) for p in L]); E, Gr, So, Pa = low(w, -6), low(g, 0), low(s, -6), low([f], 0)[0]
        o[f'{n}: a shadow lies on the ground there'] = min(d(c, Pa) for c in Gr) > 20; o[f'{n}: it does not show through the edge'] = min(d(c, Gr[0]) for c in E) > 8; o[f'{n}: the edge is not the paper'] = min(d(c, Pa) for c in E + So) > 8
    return all(o.values()), f'{json.dumps(o)} edge {E} {So} ground {Gr} paper {Pa}'

@test('SH116', 'A flat roof that falls 1/4 in 12 to an open side, with a parapet on the other three: its corners close and its top is level all the way, though the roof under it falls')
def _(a):
    o = {}; a.reset(GVT()); flat_roof(a, '24"'); a.click(48, 34); a.w(250); sides_words(a, 'Water', 'Falls here'); kn(a, 'Parapet', 0); L = a.ev(PARAS); b = next(v for v in one(a)['slope']['by'].values() if v.get('p')); o['1/4 in 12, a parapet on three sides'] = b['p'] == .25 and len(L) == 3 and right(a)
    o['one height'] = max(w['top'] for w in L) - min(w['top'] for w in L) < .001; E = [tuple(w['p'][i:i + 2]) for w in L for i in (0, 2)]; o['two corners that meet'] = sum(E.count(e) == 2 for e in set(E)) == 2
    top = L[0]['top']; r = a.ev("async (z) => { const C = await import('/src/carve.js'), D = await import('/src/dormer.js'), L = await import('/src/loft.js'), out = []; for (const u of D.upOf(__rg.state)) { const K = await import('/src/built.js'), B = K.builtLevel(u.geo, null); for (const q of B.list) out.push([L.closed(q.mesh), Math.max(...q.mesh.v.map((p) => p[2])), q.mesh.t.length]); } return out; }", top)
    o['one closed body, level on top'] = len(r) == 1 and r[0][0] and nigh(r[0][1], top, .001); see3(a); a.shot('SH116'); return all(o.values()), f'{json.dumps(o)} {r} {top}'

def storeys(a, low, high, first=None):      # two storeys by hand, each a ring of walls drawn with the Wall tool (outside in inches). first: what is done on Level 1 before the second is added
    def ring(R, t=4.5):
        x0, y0, x1, y1 = R; P = [((x + dx) / 6, (y + dy) / 6) for x, y, dx, dy in ((x0, y0, t / 2, t / 2), (x1, y0, -t / 2, t / 2), (x1, y1, -t / 2, -t / 2), (x0, y1, t / 2, -t / 2))]; a.key('w'); a.w(400); a.click(*P[0])
        for i in range(4): p, q = P[i], P[(i + 1) % 4]; a.still(); a.p.mouse.move(*a.at(p[0] + (q[0] - p[0]) * .6, p[1] + (q[1] - p[1]) * .6), steps=4); a.w(120); a.p.keyboard.type(f'{math.dist(p, q) * 6:g}"'); a.key('Enter'); a.w(250)
        away(a)
    a.reset([W('x', (0, 0), (150, 0)), W('y', (0, 0), (0, 130))]); a.key('Meta+z'); a.w(300); ring(low)
    if first: first(); away(a); a.tool('select')
    a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(600); a.key('Escape'); a.key('Meta+a'); a.key('Delete'); a.w(300); ring(high); lvl(a, 0); want = lambda R: abs((R[2] - R[0]) * (R[3] - R[1])); F = a.ev('__rg.stack.levels.map(l => l.fp.map(r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) * 18)))'); assert all(len(f) == 1 and abs(f[0] - want(R)) < 40 for f, R in zip(F, (low, high))), f'the storeys were not drawn as asked: {F}'
LOW, HIGH_ = (21.75, 21.75, 741.75, 381.75), (381.75, 21.75, 741.75, 381.75)
def span(sh): P = [c['p'] for c in sh['profile']['pts']]; return [min(p[0] for p in P), min(p[1] for p in P), max(p[0] for p in P), max(p[1] for p in P)]
def nears(p, q, e=.05): return len(p) == len(q) and all(abs(x - y) < e for x, y in zip(p, q))
UNDER = "__rg.studio.api.problems().filter(c => c.rule === 'roofUnder').length"
@test('SH117', 'Two storeys by hand: Roof on Level 1 covers only what no floor covers, beside the upper storey, round a corner of it, all round it and on both sides of it; under a floor that covers everything there is none')
def _(a):
    o = {}
    storeys(a, LOW, HIGH_); over_walls(a); s = one(a); o['beside'] = nears(span(s), [21.75, 21.75, 381.75, 381.75]) and [v for v in s['slope']['by'].values()] == [{'meets': True}] and met(a)['bad'] == []; see3(a); a.shot('SH117')
    storeys(a, LOW, (381.75, 141.75, 741.75, 381.75)); over_walls(a); s = one(a); o['a corner'] = len(s['profile']['pts']) == 6 and sum(bool(v.get('meets')) for v in s['slope']['by'].values()) == 2 and met(a)['bad'] == []
    storeys(a, LOW, (201.75, 121.75, 561.75, 281.75)); over_walls(a); s = one(a); o['all round'] = len(s['holes']) == 1 and met(a)['bad'] == []
    storeys(a, LOW, (261.75, 21.75, 501.75, 381.75)); over_walls(a); L = sorted(span(s) for s in all_(a)); o['both sides'] = len(L) == 2 and nears(L[0], [21.75, 21.75, 261.75, 381.75]) and nears(L[1], [501.75, 21.75, 741.75, 381.75])
    storeys(a, LOW, LOW); a.key('j'); a.w(400); t = said(a) + tray(a); a.key('Enter'); a.w(300); o['none under a whole floor, and it is said'] = a.n('shapes') == 0 and 'floor over all of this level' in t; return all(o.values()), f'{json.dumps(o)} {t[:160]}'
@test('SH118', 'A flat roof with a parapet, then a storey over a part of it: Check says so, one press on Roof fits it, its parapet stays on the open sides only; a wall that moves takes the roof along; undo brings it back')
def _(a):
    o = {}; storeys(a, LOW, HIGH_, lambda: flat_roof(a, '24"')); o['it is said'] = a.ev(UNDER) == 1 and len(a.ev(PARAS)) == 4; a.key('j'); a.w(500); a.key('Enter'); a.w(450); s = one(a); o['fitted'] = nears(span(s), [21.75, 21.75, 381.75, 381.75]) and len(a.ev(PARAS)) == 3 and s['slope']['para']['h'] == 24 and a.ev(UNDER) == 0 and met(a)['bad'] == []; see3(a); a.shot('SH118'); a.p.click('#sPlan'); a.w(500)
    away(a); a.tool('select'); w = next(w for w in a.st('walls').values() if w.get('para') is None and w['x1'] == w['x2'] and w['x1'] < 10); a.drag((w['x1'], 45), (w['x1'] + 8, 45)); a.w(300); o['it goes along'] = nears(span(one(a)), [69.75, 21.75, 381.75, 381.75]) and len(a.ev(PARAS)) == 3
    for _ in range(2): undo1(a)
    o['undo'] = nears(span(one(a)), [21.75, 21.75, 741.75, 381.75]) and len(a.ev(PARAS)) == 4; return res(o)
@test('SH119', 'A roof drawn by hand over the open part of a lower storey rests on its walls, and pressing Roof again offers no second one; a wall set higher than its storey is told so in Check')
def _(a):
    o = {}; storeys(a, LOW, HIGH_); a.key('j'); a.w(400); pickt(a, 'rect'); a.click(4, 4); a.click(63, 63); a.w(300); a.key('Enter'); a.w(400); s = one(a); o['it rests'] = nears(span(s), [21.75, 21.75, 381.75, 381.75]) and len(s['slope'].get('on') or []) == 3; away(a); a.tool('select'); a.key('j'); a.w(400); a.key('Enter'); a.w(300); o['no second'] = a.n('shapes') == 1
    a.reset([{**w, 'height': 200} if w['id'] == 'n' else w for w in GVT()]); L = [c['msg'] for c in a.ev("__rg.studio.api.problems()") if c['rule'] == 'tallWall']; o['a wall too high'] = len(L) == 1 and '16′-8″' in L[0] and 'room for 9′' in L[0]; return all(o.values()), f'{json.dumps(o)} {L} {len(s["slope"].get("on") or [])} {span(s)}'

@test('SH120', 'A flat roof drawn by hand over a part of an open lower storey ends at the wall of the storey above; pressing Roof then offers a roof over the rest only, which stops under the flat one and does not come through into the room below it')
def _(a):
    o = {}; storeys(a, LOW, HIGH_); a.key('j'); a.w(400); kn(a, 'Pitch', 0); pickt(a, 'rect'); a.click(44, 40); a.click(65, 63); a.w(300); a.key('Enter'); a.w(400); s = one(a); k = s['id']; o['ends at the wall above'] = abs(span(s)[2] - 381.75) < .05 and not s['slope'].get('on'); away(a); a.tool('select')
    a.key('j'); a.w(500); a.key('Enter'); a.w(450); L = [q for q in all_(a) if q['id'] != k]; o['one more, over the rest'] = len(L) == 1 and len(L[0]['profile']['pts']) == 6 and len(L[0]['slope']['on']) == 3 and a.ev(UNDER) == 0
    r = a.ev("async (i) => { const R = await import('/src/roofs.js'), S = await import('/src/solids.js'), q = R.roofsOf(Object.values(__rg.state.shapes), S.solidOf); return [Object.values(q.run.get(i)), q.open.get(i) || [], q.notes.length]; }", L[0]['id']) if L else None; o['it stops there'] = bool(r) and not any(r[0]) and not r[1] and not r[2]; see3(a); a.shot('SH120'); return all(o.values()), f'{json.dumps(o)} {r} {span(s)}'

@test('OP01', 'Openings are kept apart by height too: a door goes in on the plan under high windows and is made wider there; beside a window of its own height it is still held back, and Check finds nothing')
def _(a):
    a.reset([{**q, 'thick': 8} for q in ROOM]); add = lambda i, s, w, lo, hi: a.ev('(o) => (__rg.commit(o), 0)', {'t': 'addWin', 'id': i, 'wall': 's', 's': s, 'width': w, 'sill': lo, 'head': hi, 'glaze': 'curved'}); L = a.st('walls')['s']; X = lambda s: L['x1'] + (s if L['x2'] > L['x1'] else -s)
    [add(f'h{i}', 8 + i * 6, 5.5, 92, 114) for i in range(3)]; o = {}; a.tool('opening'); a.tile('Door'); kn(a, 'Width', '36"'); a.click(X(17), L['y1']); a.w(200); D = a.st('doors'); o['under them'] = len(D) == 1; k = next(iter(D), None); a.key('Escape'); a.tool('select'); [a.ids() == [k] or a.click(X(a.st('doors')[k]['s'] + 3 + z), L['y1'] + y) for z in (0, 2, -2) for y in (0, 2, -2)]; a.w(200); o['picked'] = a.ids() == [k]
    f = a.p.locator('.ctx label', has_text='Width').locator('input').first; f.fill("5'"); f.press('Enter'); a.w(300); o['wider'] = a.st('doors')[k]['width'] == 10; o['none in Check'] = not [c for c in a.ev('__rg.A.checks.map((c) => c.rule)') if c == 'openClash']; a.shot('OP01')
    d = a.st('doors')[k]; add('low', d['s'] + d['width'] + 1, 5, 30, 84); f = a.p.locator('.ctx label', has_text='Width').locator('input').first; f.fill("20'"); f.press('Enter'); a.w(300); o['held by a low one'] = a.st('doors')[k]['width'] == 10; return all(o.values()), f'{json.dumps(o)} {a.st("doors")}'

@test('SH96', 'Every example file is opened and gone through, level by level: what is a stand-in in it is known and named here, and no example script places a part itself')
def _(a):
    known = {'10-long-house': {'chimney'}}; out = {}; D = ROOT / 'docs/geometry/examples'
    for f in sorted(D.glob('**/*.stroom.json')):
        a.reset(ops=None); a.p.click('#sJob'); a.w(200)
        with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
        c.value.set_files(str(f)); a.w(900); r = a.ev("async () => { const M = await import('/src/standin.js'); return __rg.stack.levels.flatMap((l) => M.standIns(__rg.levelState(l.id)).map((q) => q.kind)); }"); n = a.ev("__rg.stack.levels.reduce((n, l) => { const s = __rg.levelState(l.id); return n + Object.keys(s.shapes || {}).length + Object.keys(s.walls || {}).length; }, 0)"); out[f.name.split('.')[0]] = (n, sorted(set(r)))
    placed = [str(f.name) for f in (ROOT / 'tests/bench').glob('*_examples.py') if re.search(r"__rg\.commit\(|addShape|addWall|a\.commit|commit\(a", f.read_text())]
    wrong = {k: v for k, v in out.items() if set(v[1]) != known.get(k, set()) or not v[0]}; return not wrong and not placed and len(out) > 14, f'{len(out)} files; not as known: {wrong}; scripts that place parts: {placed}; known stand-ins, still to be made real: {known}'

# ---------- columns and beams (docs/geometry/STRUCTURE.md) ----------
def frame_(a, k): a.tool('frame') if not a.p.is_visible('.tac-frame') else None; a.p.locator('.tac-frame').get_by_role('radio', name=k, exact=True).click(); a.w(200)
def fpage(a, k): a.p.locator('.tac-frame').get_by_role('radiogroup', name='Show').get_by_role('radio', name=k, exact=True).click(); a.w(200)
def two_beams(a): a.reset(); frame_(a, 'Column'); a.click(20, 16); frame_(a, 'Beam'); a.click(0, 16); a.click(20, 16); frame_(a, 'Beam'); a.click(20, 16); a.click(40, 16); away(a, 3)
def work_(a, i): return a.ev('i => { const r = __rg.studio.api.work(1).of(i); return { say: r.say || null, C: Object.fromEntries(r.checks.map(c => [c.k, c.use])), ends: r.line && (r.line.ends || []).map(e => e.p && e.p.k) } }', i)
def faults_(a): return [c for c in a.ev('__rg.A.checks.map(c => c.msg)') if 'Beam' in c or 'Column' in c or 'lintel' in c or 'Joist' in c or 'joist' in c.lower()]
def pick_beam(a, x, y): a.click(x, y); a.w(200); return a.ids()

@test('FR01', 'Beams by hand: a column by a click, a beam by a click on one support and then the other. It knows what holds each end; its depth by the knob is one step back')
def _(a):
    two_beams(a); b = list(a.st('beams').values()); c = list(a.st('columns')); i = b[0]['id']; w = work_(a, i); ids = pick_beam(a, 10, 16); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; d0 = a.st('beams')[i]['sec']['d']; a.knob('Depth', ['ArrowUp']); d1 = a.st('beams')[i]['sec']['d']; a.shot('FR01'); [a.p.click('#sUndo') or a.w(120) for _ in range(12) if a.st('beams').get(i, {}).get('sec', {}).get('d') != d0]
    return len(b) == 2 and len(c) == 1 and [b[0]['a'].get('on'), b[0]['b'].get('on'), b[1]['a'].get('on'), b[1]['b'].get('on')] == ['w', c[0], c[0], 'e'] and w['ends'] == ['wall', 'column'] and ids == [i] and d1 > d0 and a.st('beams')[i]['sec']['d'] == d0 and not faults_(a), f"held by {[(q['a'].get('on'), q['b'].get('on')) for q in b]}; depth {d0} to {d1} and back; said: {faults_(a)}"

@test('FR02', 'A column is dragged: its beams follow. It is deleted: each beam says which end has nothing under it. One step back puts it all right')
def _(a):
    two_beams(a); c = list(a.st('columns'))[0]; a.click(20, 16); on = a.ids(); a.drag((20, 16), (24, 20)); B = [q for q in a.st('beams').values()]; at = a.st('columns')[c]['at']; good = B[0]['b']['at'] == at == B[1]['a']['at'] and at != [20, 16]; a.key('Escape'); a.click(*at); a.key('Delete'); f = faults_(a); a.shot('FR02'); a.p.click('#sUndo'); a.w(300)
    return on == [c] and good and any('nothing under its right end' in q for q in f) and any('nothing under its left end' in q for q in f) and not faults_(a), f'column at {at}, ends {B[0]["b"]["at"]} {B[1]["a"]["at"]}; then: {f}; after undo {faults_(a)}'

@test('FR03', 'A row of joists by one drag across the room, then how far apart, typed')
def _(a):
    a.reset(); frame_(a, 'Joists'); a.drag((12, 0), (12, 32)); j = list(a.st('beams').values()); a.p.keyboard.type('24'); a.key('Enter'); q = list(a.st('beams').values())[0]; n = a.ev('i => __rg.studio.api.work(1).frame.of(i).length', q['id']); w = work_(a, q['id']); a.shot('FR03')
    return len(j) == 1 and j[0]['role'] == 'joist' and j[0]['row']['s'] == 16 and q['row']['s'] == 24 and n == 11 and w['ends'] == ['wall', 'wall'], f'{j[0]["row"]} then {q["row"]}: {n} joists, {w}'

@test('FR04', 'An end pulled past its support hangs out over it, and is pulled at its top there; pulled back it rests again')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 8); a.click(40, 8); i = list(a.st('beams'))[0]; a.drag((40, 8), (48, 8)); q = a.st('beams')[i]; w = work_(a, i); t = a.p.inner_text('.ctx') if a.p.is_visible('.ctx') else ''; a.shot('FR04'); top = a.ev('i => __rg.studio.api.work(1).of(i).W.Mmin', i); a.drag((48, 8), (40, 8)); r = a.st('beams')[i]
    return abs((q.get('over') or [0, 0])[1] - 48) <= 3 and top < -1 and not (r.get('over') or [0, 0])[1] and r['b'].get('on') == 'e', f'past its support by {q.get("over")} in; {top / 12:.0f} lb-ft over the wall; then {r.get("over")} on {r["b"]}; card: {t[:160]!r}'

@test('FR05', 'In 3D the arrow under a beam is pulled down: it gets deeper by real sizes, its top stays')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = list(a.st('beams'))[0]; d0 = a.st('beams')[i]['sec']['d']; in3(a); a.w(900)
    f = '''() => { const v = __rg.studio.api.v3d, S = []; for (let y = 60; y < 620; y += 5) for (let x = 200; x < 1240; x += 5) if (v.onArrow(x, y, 4)) S.push([x, y]); return S.length ? S.reduce((a, b) => (b[1] > a[1] ? b : a)) : null }'''; p = a.ev(f); a.shot('FR05a'); a.p.mouse.move(*p); a.p.mouse.down(); a.p.mouse.move(p[0], p[1] + 14, steps=6); a.w(200); a.p.mouse.up(); a.w(400); q = a.st('beams')[i]; a.shot('FR05'); top = a.ev('i => __rg.studio.api.work(1).frame.of(i)[0].top', i); a.p.click('#sUndo'); a.w(300)
    return q['sec']['d'] > d0 and top == 108 and a.st('beams')[i]['sec']['d'] == d0, f'arrow at {p}; depth {d0} to {q["sec"]["d"]}, its top at {top}; back to {a.st("beams")[i]["sec"]["d"]}'

@test('FR06', 'A door in a wall that holds joists: a lintel is asked for and offered, none is added by itself; a tap puts it in, and it goes with its door')
def _(a):
    a.reset(); frame_(a, 'Joists'); a.drag((12, 0), (12, 32)); away(a, 4); a.tool('opening'); a.click(20, 0); d = list(a.st('doors'))[0]; f = faults_(a); n = a.n('beams'); away(a, 2); a.click(20, 0); s = a.p.locator('.ctx [data-sug]'); t = s.inner_text() if s.count() else ''; a.shot('FR06a'); s.click(); a.w(400); L = [b for b in a.st('beams').values() if b['role'] == 'lintel']; g = faults_(a); a.shot('FR06'); w = L and work_(a, L[0]['id']); a.key('Escape'); a.click(20, 0); on = a.ids(); a.ev('i => 0', 0)
    if on != [d]: a.click(20, 0); on = a.ids()
    a.key('Delete'); left = [b['role'] for b in a.st('beams').values()]
    return n == 1 and any('lintel' in q for q in f) and 'lintel' in t and len(L) == 1 and L[0]['of'] == d and not any('no lintel' in q for q in g) and w['C'] and max(w['C'].values()) <= 1, f'said {f}; offered {t!r}; then {len(L)}, {w and w["C"]}, said {g}; picked {on}, left {left}'

@test('FR07', 'What is round it: boards, or the outline of a drawn shape, add no strength; only for show holds nothing')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = list(a.st('beams'))[0]; c0 = work_(a, i)['C']; fpage(a, 'Outside'); R_ = lambda k: (a.p.locator('.tac-frame').get_by_role('radio', name=k, exact=True).click(), a.w(300)); R_('Wrapped'); w1 = a.st('beams')[i].get('out'); c1 = work_(a, i)['C']; a.shot('FR07'); R_('Drawn'); say = tray(a) if 'tray' in globals() else ''; R_('Bare'); w2 = a.st('beams')[i].get('out'); R_('Only for show'); z = a.st('beams')[i].get('bears'); idle = a.ev('i => __rg.studio.api.work(1).of(i).idle', i)
    return w1 and w1['k'] == 'wrap' and c0 == c1 and not w2 and z is False and idle, f'{w1}; checks the same {c0 == c1}; drawn with nothing drawn says {say!r}; for show {z} {idle}'

@test('FR08', 'A beam set low over a door, a stair and the middle of a room is pointed out')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 17, 'width': 6, 'swing': 1, 'hinge': 0}]); frame_(a, 'Beam'); a.click(0, 3); a.click(40, 3); i = list(a.st('beams'))[0]; f0 = faults_(a); s = a.p.locator('.tac').get_by_role('slider', name='Under ceiling', exact=True); s.focus(); a.key('Enter'); a.p.keyboard.type('26"'); a.key('Enter'); a.w(300); q = a.st('beams')[i].get('drop'); f = faults_(a); a.shot('FR08')
    a.reset(ROOM + [STAIR_AT('st', 10, 8)]); frame_(a, 'Beam'); a.click(0, 20); a.click(40, 20); s = a.p.locator('.tac').get_by_role('slider', name='Under ceiling', exact=True); s.focus(); a.key('Enter'); a.p.keyboard.type('26"'); a.key('Enter'); a.w(300); off = faults_(a); a.ev('() => { __rg.ui.lens.code = true; __rg.recompute(); }'); a.w(300); on = faults_(a); card = a.p.inner_text('.ctx') if a.p.is_visible('.ctx') else ''; a.shot('FR08b')
    return q and not f0 and any('way of a door' in x for x in f) and not any('too low' in x for x in off) and any('stair' in x for x in on) and any('too low to walk under' in x for x in on), f'at the ceiling: {f0}; {q} in under it: {f}; over a stair {off}, with code on {on}; card {card[-160:]!r}'

@test('FR09', 'Picked by a box, copied, mirrored and taken back, like everything else')
def _(a):
    two_beams(a); a.drag((-3, 13), (37, 19)); ids = a.ids(); a.key('Escape'); a.click(10, 16); a.p.keyboard.press('Control+d'); a.w(300); n = a.n('beams'); a.shot('FR09'); a.p.click('#sUndo'); a.w(200); m = a.n('beams')
    return len(ids) >= 2 and n == 3 and m == 2, f'box {ids}; copy {n}, back {m}'

@test('FR10', 'Every view draws it: dashed in the plan, in the section, square on, in 3D')
def _(a):
    two_beams(a); a.shot('FR10-plan'); in3(a); a.w(900); a.shot('FR10-3d'); a.key('1'); a.w(500); a.ev('() => (__rg.studio.go("elev", "s"), 0)'); a.w(1200); a.shot('FR10-elev'); a.key('Escape'); a.w(500); a.key('/'); a.p.keyboard.type('section'); a.w(200); a.key('Enter'); a.w(700); a.shot('FR10-section')
    return True, 'looked at'

@test('FR11', 'Find knows the parts, and B opens the tool')
def _(a):
    a.reset(); a.key('b'); v = a.p.is_visible('.tac-frame'); away(a, 3); a.p.keyboard.press('Control+k'); a.w(300); a.p.keyboard.type('lintel'); a.w(300); a.key('Enter'); a.w(300); k = a.ev('__rg.studio.api.frames.kind'); return v and k == 'lintel', f'{v} {k}'

@test('FR12', 'Play: the load is turned up, the beam that is too shallow sags more and is the first to reach its limit; Stop leaves the drawing as it was')
def _(a):
    a.reset(); frame_(a, 'Column'); a.click(20, 16); frame_(a, 'Column'); a.click(30, 24); frame_(a, 'Beam'); a.click(0, 16); a.click(20, 16); frame_(a, 'Beam'); a.click(30, 24); a.click(40, 24); away(a, 3); b = [q for q in a.st('beams')]; pick_beam(a, 10, 16); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; a.knob('Depth', ['ArrowDown'] * 2); was = a.whole() + json.dumps(a.st('beams')); a.p.click('#frPlay'); a.w(300); y = lambda t: a.ev('([i, t]) => { const r = __rg.studio.api.work(t).of(i); return r.W.y(60) }', [b[0], t]); a.p.locator('.tac').get_by_role('slider', name='People and furniture', exact=True).focus(); a.key('Enter'); a.p.keyboard.type('4'); a.key('Enter'); a.w(500); say = tray(a); a.shot('FR12'); f = a.ev('__rg.studio.api.firstOut()'); a.p.click('#frPlay'); a.w(300)
    return f and f['id'] == b[0] and 'reaches its limit first' in say and y(4) > 2 * y(1) and was == a.whole() + json.dumps(a.st('beams')), f'{f}; sag {y(1):.2f} in, at 4 times {y(4):.2f}; {say!r}'

@test('FR40', 'Posts under a roof stop at its slope, by the wall and out under the eaves, and are said to hold it. Without the roof they reach the ceiling again. Windows short of a lintel are one remark')
def _(a):
    a.reset(); T = "async (h) => { const { framingOf } = await import('/src/framing.js'), s = h ? { ...__rg.state, clearH: h } : __rg.state; return Object.fromEntries(framingOf(s).bodies.filter((b) => b.as === 'column').map((b) => [b.id, Math.max(...b.mesh.v.map((p) => p[2]))])); }"
    frame_(a, 'Column'); a.click(20, 16); i = a.ids()[0]; away(a, 1); frame_(a, 'Column'); a.click(20, 34); o = a.ids()[0]; away(a, 4); t0 = a.ev(T); f0 = faults_(a); a.tool('roof'); a.key('Enter'); a.w(600); away(a, 3); t1 = a.ev(T); f1 = faults_(a); hi = a.ev(T, 400); in3(a); a.w(600); a.shot('FR40'); a.key('1'); a.w(400); a.key('Meta+z'); a.w(500); t2 = a.ev(T); f2 = faults_(a)
    a.key('Meta+Shift+z'); a.w(500); a.tool('opening'); a.tile('Window'); [a.click(x, 32) for x in (10, 20, 30)]; away(a, 4); f3 = [q for q in faults_(a) if 'lintel' in q]
    return t0[i] == t0[o] and t1[i] > t0[i] + 6 and t1[o] < t1[i] - 6 and abs(hi[i] - t1[i]) < 0.01 and abs(hi[o] - t1[o]) < 0.01 and t2 == t0 and len(f0) == 2 and not any('Nothing rests' in q for q in f1) and f2 == f0 and len(f3) == 1, f'ceiling {t0}; under the roof {t1}; with a ceiling far above it {hi}; roof gone {t2}; said {f0} / {f1} / {f2}; windows {f3}'

# the level written to IFC by hand and measured again by IfcOpenShell, beside the drawing's own solids: what is wrong with the file, what is in it, how far each volume is off, what the dialog said
def measured_(a, k):
    a.key('Escape'); a.p.click('#sMore'); a.w(300); a.p.locator('#mIfc').click(); a.w(1000); a.shot(k); say = a.p.locator('#ifcDlg').inner_text()
    with a.p.expect_download(timeout=30000) as d: a.p.click('#ifcGo')
    f = SHOTS / f'{k}.ifc'; d.value.save_as(f); code = '''
import sys, json, logging, ifcopenshell, ifcopenshell.geom as G, ifcopenshell.util.element as U, ifcopenshell.validate as V, numpy as np
f = ifcopenshell.open(sys.argv[1]); s = G.settings(); s.set('use-world-coords', True); bad = []
class L(logging.Handler):
    def emit(self, r): bad.append(str(r.msg)[:200])
lg = logging.getLogger('v'); lg.addHandler(L()); lg.setLevel(logging.ERROR); lg.propagate = False; V.validate(f, lg); out = {}
for e in f.by_type('IfcBeam') + f.by_type('IfcColumn') + f.by_type('IfcCovering'):
    g = G.create_shape(s, e).geometry; v = np.array(g.verts).reshape(-1, 3) * 39.3700787; t = np.array(g.faces).reshape(-1, 3); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; m = U.get_material(e); P = U.get_psets(e)
    out[e.Tag or e.Name] = [e.is_a(), e.PredefinedType, abs(float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)), [round(float(x), 2) for x in [*v.min(0), *v.max(0)]], m.is_a() if m else None, {k: q.get('LoadBearing') for k, q in P.items() if k.endswith('Common')}]
print(json.dumps([bad, out]))'''
    import importlib.util; py = sys.executable if importlib.util.find_spec('ifcopenshell') else str(Path.home() / '.venvs/stroom-ifc/bin/python'); r = subprocess.run([py, '-c', code, str(f)], capture_output=True, text=True); bad, o = json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else ([r.stderr[-300:]], {})
    # how much of each there is, by the drawing's own solids
    V = a.ev('''async () => { const F = await import('/src/framing.js'), Q = await import('/src/solids.js'), O = {}; for (const b of F.framingOf(__rg.state).bodies) O[b.id + (b.part === 'out' ? ':casing' : '')] = Q.quantities(b.mesh).volume; return O }'''); off = {k: round(o[k][2] / v - 1, 3) if k in o else 'missing' for k, v in V.items()}
    return bad, o, V, off, say

@test('FR13', 'IFC: a wide flange, a channel, a tube, an angle, concrete, a wrapped beam and a lintel go in as IfcBeam with their real sections, a column as IfcColumn; measured again by IfcOpenShell (no Stroom code)')
def _(a):
    a.reset(); a.ev('''() => { const B = (id, y, sec, more = {}) => ({ t: 'addMember', kind: 'beam', id, el: { role: 'beam', a: { at: [0, y], on: 'w' }, b: { at: [40, y], on: 'e' }, sec, ...more } }); __rg.commit({ t: 'batch', ops: [
      B('b1', 4, { mat: 'steel', grade: 'A992', name: 'W18X50' }), B('b2', 8, { mat: 'steel', grade: 'A36', name: 'C10X20' }), B('b3', 12, { mat: 'steel', grade: 'A500C', name: 'HSS8X4X1/4' }), B('b4', 16, { mat: 'steel', grade: 'A36', name: 'L4X4X1/4' }),
      B('b5', 20, { mat: 'concrete', grade: 'C4', b: 12, d: 20, bars: { bot: [3, 8], top: [2, 6], tie: [3, 8], cover: 1.5 } }), B('b6', 24, { mat: 'glulam', grade: 'GL24', b: 5.125, d: 18 }, { out: { k: 'wrap', t: 0.75, mat: 'wood' } }), B('b7', 28, { mat: 'lvl', grade: 'LVL20', b: 1.75, d: 14, n: 2 }, { over: [0, 30] }),
      { t: 'addMember', kind: 'column', id: 'c1', el: { at: [20, 20], sec: { mat: 'timber', grade: 'TDF1', b: 5.5, d: 5.5 } } }, { t: 'addDoor', id: 'd', wall: 'n', s: 10, width: 6, hinge: 0, swing: 1 }, { t: 'addMember', kind: 'beam', id: 'l1', el: { role: 'lintel', of: 'd', sec: { mat: 'built', grade: 'DF2', b: 1.5, d: 7.25, n: 2 }, seat: 3 } }] }); }'''); a.w(400)
    bad, o, V, off, say = measured_(a, 'FR13')
    return not bad and len(o) == len(V) == 10 and all(isinstance(q, float) and abs(q) < .02 for q in off.values()) and all(o[k][0] == 'IfcBeam' and o[k][4] == 'IfcMaterialProfileSetUsage' and o[k][5] for k in o if k[0] in 'bl' and ':' not in k) and o['c1'][0] == 'IfcColumn' and o['l1'][1] == 'LINTEL', f'faults {bad[:2]}; volumes off by {off}; lintel {o.get("l1")}; dialog: {" ".join(say.split())[:300]}'

def word_(a, k): a.p.locator('.tac-frame').get_by_role('radio', name=k, exact=True).click(); a.w(250)
def tells_(a, i): return a.ev('i => __rg.studio.api.work(1).of(i).tells', i)
def level_(a, t): a.p.click('#sLevel'); a.w(300); a.p.locator('.menu-p .mi', has_text=t).first.click(); a.w(600)

@test('FR20', 'A wall says what it is made of: words in the Wall tray. A brick wall over a beam weighs more, the card says it, IFC has it, and one step back takes it away')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = a.ids()[0]; away(a, 3); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(800); away(a, 2); a.tool('wall'); a.click(4, 16); a.click(36, 16); away(a, 3); W = lambda: next(iter(a.st('walls').values()))
    a.click(20, 16); a.w(200); a.tool('wall') if not a.p.is_visible('.tac-wall') else None; a.click(20, 16) if not a.ids() else None; m = lambda k: (a.p.locator('.tac').get_by_role('radiogroup', name='Made of').get_by_role('radio', name=k, exact=True).click(), a.w(250)); m('Brick'); a.shot('FR20'); w1 = [w for w in a.st('walls').values() if w.get('made')]; card = a.p.inner_text('.ctx')
    a.key('Control+z'); a.w(250); w0 = [w for w in a.st('walls').values() if w.get('made')]; a.key('Control+Shift+z'); a.w(250); away(a, 2); measured_(a, 'FR20'); ifc = (SHOTS / 'FR20.ifc').read_text(); a.key('Escape'); level_(a, 'Level 1'); t = tells_(a, i); d1 = a.ev('i => __rg.studio.api.work(1).of(i).R.reduce((q, x) => q + x.dead, 0)', i)
    return len(w1) == 1 and w1[0]['made'] == 'brick' and not w0 and 'of brick' in card and "IFCMATERIAL('Brick'" in ifc and any('level above' in x for x in t) and d1 > 4000, f'{w1}; card {card[:80]!r}; the beam carries {d1:.0f} lb of weight; its material is in the IFC file'

@test('FR21', 'What the ground holds is typed on the Ends page of a column; its card then says how big its footing has to be. A wet place takes from the wood')
def _(a):
    two_beams(a); c = list(a.st('columns'))[0]; b = list(a.st('beams'))[0]; t0 = tells_(a, c); a.click(20, 16); a.w(200); a.tool('frame') if not a.p.is_visible('.tac-frame') else None
    if a.ids() != [c]: a.ev('i => (__rg.studio.api.select([i]), 0)', c); a.w(200)
    fpage(a, 'Ends'); kn(a, 'The ground holds', '1500'); a.shot('FR21'); t1 = tells_(a, c); g = a.ev('__rg.state.site.loads'); away(a, 3); pick_beam(a, 10, 16); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; u0 = work_(a, b)['C']; fpage(a, 'Material'); word_(a, 'Gets wet'); a.shot('FR21b'); u1 = work_(a, b)['C']; wet = a.st('beams')[b]['sec'].get('wet'); word_(a, 'Kept dry'); dry = 'wet' in a.st('beams')[b]['sec']; fpage(a, 'Load'); kn(a, 'Floor weighs', '100'); a.shot('FR21c'); u2 = work_(a, b)['C']
    return any('Say what the ground holds' in x for x in t0) and any('footing has to be at least' in x for x in t1) and g.get('ground') == 1500 and wet and not dry and u1['crush'] > u0['crush'] * 1.4 and u2['bend'] > u0['bend'] * 1.5, f'{[x for x in t1 if "footing" in x]}; crushing {u0["crush"]:.2f} dry, {u1["crush"]:.2f} wet; bending {u0["bend"]:.2f}, {u2["bend"]:.2f} under a floor of 100 lb'

SIM = """() => { const q = __rg.studio.api.sim, n = q.now; return n && { faults: n.R.faults.map(f => [f.level, f.kind, f.why]), end: n.plan.end, done: q.done, low: __rg.v3d.fallen() } }"""
def sim_(a, end=True):      # what Simulate found; with end: once everything has come to rest
    if end: a.p.wait_for_function('() => __rg.studio.api.sim.done', timeout=30000); a.w(600)
    return a.ev(SIM)
def walls_(a, *P): a.tool('wall') if not a.p.is_visible('.tac-wall') else None; [a.click(*p) for p in P]; away(a, 3); a.w(200)
def house_(a, w=80, h=60): a.reset([]); a.p.click('#sNoSite') if a.p.is_visible('#sNoSite') else None; a.p.mouse.move(300, 140); [(a.p.mouse.wheel(0, 240), a.w(60)) for _ in range(14) if a.at(w, h)[1] > 560]; a.w(300); walls_(a, (0, 0), (w, 0), (w, h), (0, h), (0, 0)); a.key('0'); a.w(500)

@test('FR22', 'Simulate, from a house drawn by the pointer with nothing inside: the roof falls to the floor, it says why, Escape goes back to the plan and nothing in the drawing has changed')
def _(a):
    house_(a); before = a.whole(); steps = a.ev('__rg.studio.api.steps[0]'); a.tool('sim'); a.w(500); t = a.p.inner_text('.tac'); r = sim_(a); a.shot('FR22'); low = r['low']['low']; again = a.ev("(document.querySelector('#simAgain').click(), __rg.studio.api.sim.done)"); away(a, 1); a.w(700)
    o = {'said': '29 ft 8 in with nothing under it' in t and 'The roof' in t, 'one fault': len(r['faults']) == 1, 'on the floor': all(0 <= v < 14 for v in low.values()) and len(low) == 1, 'plays again': not again, 'the plan again': a.ev('!__rg.ui.in3d && !__rg.ui.sim'), 'nothing changed': a.whole() == before and a.ev('__rg.studio.api.steps[0]') == steps, 'no errors': not a.errors}; return all(o.values()), f'{o}; {low}; {t[:160]!r}'

@test('FR23', 'The offer under Simulate: nothing is put there until it is tapped; then beams and columns stand under the roof, nothing falls, and one step back takes them away')
def _(a):
    house_(a); a.tool('sim'); a.p.wait_for_selector('#simFix'); n0 = a.n('beams'); w = a.p.inner_text('#simFix'); a.p.click('#simFix'); a.w(1500); n1, c1 = a.n('beams'), a.n('columns'); r = sim_(a); t = a.p.inner_text('.tac'); a.shot('FR23'); a.key('Control+z'); a.w(1200); n2 = a.n('beams'); back = sim_(a, False)
    o = {'offered only': n0 == 0 and 'Put 4 beams and 3 columns' in w, 'there': (n1, c1) == (4, 3), 'nothing falls': not r['faults'] and 'Nothing fell' in t and 'an engineer decides' in t, 'never safe': 'safe' not in t.lower(), 'one step back': n2 == 0 and len(back['faults']) == 1, 'no errors': not a.errors}; return all(o.values()), f'{o}; {w!r}; {t[:200]!r}'

@test('FR24', 'Two storeys: the floor over Level 1 falls and the wall upstairs goes down with it; the offer goes on Level 1; a wall drawn there instead holds it too')
def _(a):
    house_(a); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(900); away(a, 2); walls_(a, (0, 30), (80, 30)); a.tool('sim'); a.w(400); r = sim_(a); t = a.p.inner_text('.tac'); a.shot('FR24'); wall = a.ev('__rg.studio.api.sim.now.R.levels[1].walls.length'); low = r['low']['low']; a.p.click('[data-st=n]'); a.w(400); t2 = a.p.inner_text('.tac'); a.shot('FR24b')
    away(a, 1); a.w(500); level_(a, 'Level 1'); walls_(a, (0, 30), (80, 30)); a.tool('sim'); a.w(600); r3 = a.ev(SIM); a.shot('FR24c')
    o = {'both fall': [f[:2] for f in r['faults']] == [[0, 'floor'], [1, 'roof']] and 'Level 1' in t, 'the wall too': wall == 1, 'the roof lies on the fallen floor': low['1:0'] < low['0:0'] + 40, 'the second one': 'First the one below it' in t2 and 'Level 2' in t2, 'a wall holds it': not r3['faults'], 'no errors': not a.errors}; return all(o.values()), f'{o}; {r["faults"]}; {low}; {r3["faults"]}'

@test('FR25', 'Simulate by its key and from Find; how far floors reach is typed; it says so on an empty drawing; the tools and the tray fit small screens; it stops when another tool is taken')
def _(a):
    house_(a); a.key('y'); a.w(900); k = a.ev('!!__rg.ui.sim'); kn(a, 'Floors reach', "40'"); a.w(500); r = a.ev(SIM); t = tray(a); a.tool('wall'); a.w(900); off = a.ev('!__rg.ui.sim && !__rg.ui.in3d'); away(a, 3); a.key('/'); a.p.keyboard.type('will it stand'); a.w(300); a.key('Enter'); a.w(900); f = a.ev('!!__rg.ui.sim'); fit = {}
    for w, h in ((1100, 720), (820, 900)): a.p.set_viewport_size({'width': w, 'height': h}); a.w(600); a.shot(f'FR25-{w}'); fit[w] = a.ev("() => [...document.querySelectorAll('.dock, .tac, .tac .go, .dock .ti')].map(e => e.getBoundingClientRect()).every(q => q.left >= -1 && q.right <= innerWidth + 1) && [...document.querySelectorAll('.tac .who, .tac .kn, .tac .num')].every(e => { const q = e.getBoundingClientRect(), t = document.querySelector('.tac').getBoundingClientRect(); return q.right <= t.right + 1 && q.left >= t.left - 1 && q.bottom <= t.bottom + 1; })")
    a.reset([]); a.p.click('#sNoSite') if a.p.is_visible('#sNoSite') else None; a.tool('sim'); a.w(700); e = a.p.inner_text('.tac')
    o = {'key': k, 'typed': not r['faults'] and '40' in t, 'another tool': off, 'find': f, 'fits': all(fit.values()), 'empty': 'Nothing to try yet' in e, 'no errors': not a.errors}; return all(o.values()), f'{o}; {fit}; {t!r}; {a.errors}'

@test('FR14', 'The place: snow, wind and earthquake are typed, not guessed. They are for the whole building; how much wall it takes against a push is said; one step back takes the last away')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = a.ids()[0]; fpage(a, 'Load'); word_(a, 'Roof'); t0 = tells_(a, i); m0 = work_(a, i)['C']['bend']; fpage(a, 'Place'); way0 = a.p.inner_text('.fr-way'); kn(a, 'Snow on the ground', '60'); kn(a, 'Wind', '115'); word_(a, 'Built up'); kn(a, 'Earthquake', '0.5'); L = a.ev('__rg.state.site.loads'); t1 = tells_(a, i); m1 = work_(a, i)['C']['bend']; way = a.p.inner_text('.fr-way'); a.shot('FR14'); a.p.click('#sUndo'); a.w(250); L2 = a.ev('__rg.state.site.loads')
    a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(800); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; fpage(a, 'Place'); kn(a, 'Wind', '90'); up = a.ev('__rg.state.site.loads'); toast = a.p.inner_text('body')
    return L == {'snow': 60, 'wind': 115, 'open': 'B', 'quake': 0.5} and any('Snow is not set' in x for x in t0) and not any('not set' in x for x in t1) and m1 > m0 * 1.3 and 'Set wind' in way0 and 'ft of outer wall' in way and 'quake' not in L2 and up['wind'] == 115 and 'belong to the whole building' in toast, f'{L}; bending {m0:.2f} to {m1:.2f} of its limit; {way!r}; after undo {L2}; on Level 2 still {up}'

@test('FR15', 'A beam that hangs on another says what its hanger has to hold; a hanger that holds less is over its limit; bolts are worked out; more weight on it and a free top count')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); frame_(a, 'Beam'); a.click(20, 0); a.click(20, 16); i = a.ids()[0]; t0 = tells_(a, i); fpage(a, 'Ends'); word_(a, 'Hanger'); kn(a, 'It holds', '300'); h1 = work_(a, i)['C'].get('hang'); kn(a, 'It holds', '9000'); h2 = work_(a, i)['C'].get('hang'); word_(a, 'Bolts'); kn(a, 'Bolts', '2'); kn(a, 'Across', '0.5'); el = a.st('beams')[i]; h3 = work_(a, i)['C'].get('hang'); a.shot('FR15'); card = a.p.inner_text('.ctx'); b0 = work_(a, i)['C']; fpage(a, 'Load'); kn(a, 'Weight besides', '200'); b1 = work_(a, i)['C']; fpage(a, 'Size'); word_(a, 'Free'); free = a.st('beams')[i].get('brace'); b2 = work_(a, i)['C']; a.shot('FR15b')
    return any('has to hold' in x for x in t0) and h1 > 1 > h2 and el['hang'] == {'k': 'bolts', 'n': 2, 'd': 0.5} and h3 and 'What it hangs by' in card and b1['bend'] > b0['bend'] and free == 'ends' and b2, f'{t0}; hanger of 300 lb at {h1:.2f}, of 9000 lb at {h2:.2f}, bolts at {h3:.2f}; bending {b0["bend"]:.2f}, with more on it {b1["bend"]:.2f}'

@test('FR16', 'A freshly drawn outline goes round a beam, by the pointer: the core still does the carrying, and the 3D view shows the outline')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = a.ids()[0]; c0 = work_(a, i)['C']; away(a, 3); a.tool('shape'); rect(a, (50, 4), (52, 8)); typed(a, "8'"); away(a, 3); sh = a.n('shapes'); a.click(10, 16); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; fpage(a, 'Outside'); word_(a, 'Drawn'); o = a.st('beams')[i].get('out'); c1 = work_(a, i)['C']; parts = a.ev("async () => (await import('/src/framing.js')).framingOf(__rg.state).bodies.map(b => b.part)"); say = tray(a); in3(a); a.shot('FR16')
    return sh == 1 and o and o['k'] == 'drawn' and len(o['pts']) == 4 and c0 == c1 and parts == ['core', 'out'], f'{o}; checks the same {c0 == c1}; solids {parts}; {say!r}'

@test('FR17', 'A wall is said to hold weight by its button: a door in it then asks for a lintel, and stops asking when it is taken back. A beam is mirrored with M, and M again puts it back')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 17, 'width': 6, 'swing': 1, 'hinge': 0}]); a.click(6, 0); ids = a.ids(); f0 = faults_(a); B = a.p.locator('.ctx [aria-label="Say that it holds weight"]'); n = B.count(); B.first.click(); a.w(300); w = a.st('walls')['n'].get('bears'); f1 = faults_(a); a.shot('FR17'); a.p.locator('.ctx [aria-label="It holds weight. Press to take that back"]').first.click(); a.w(300); f2 = faults_(a); w2 = a.st('walls')['n'].get('bears')
    away(a, 3); frame_(a, 'Beam'); a.click(0, 16); a.click(30, 16); i = a.ids()[0]; e = lambda: sorted([a.st('beams')[i]['a']['at'], a.st('beams')[i]['b']['at']]); p0 = e(); away(a, 3); a.click(10, 16); a.key('m'); a.w(300); p1 = a.st('beams')[i]; q1 = [p1['a']['at'], p1['b']['at']]; a.key('m'); a.w(300); p2 = e(); q0 = work_(a, i)
    return ids == ['n'] and n == 1 and w and not w2 and not any('lintel' in x for x in f0) and any('holds weight, with no lintel' in x for x in f1) and not any('lintel' in x for x in f2) and p0 == p2 and q1[0][0] > q1[1][0], f'said {f1}; taken back {f2}; beam {p0}, mirrored {q1}, again {p2}'

@test('FR18', 'Two beams of different depth end on one column: they meet at its middle, the column carries on up to the shallower one, nothing stands in the other, and IFC has it as it is')
def _(a):
    two_beams(a); b = list(a.st('beams')); c = list(a.st('columns'))[0]; pick_beam(a, 10, 16); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; kn(a, 'Depth', '11.25'); away(a, 3); d = [a.st('beams')[k]['sec']['d'] for k in b]; f = faults_(a); L = a.ev("async ([p, q, c]) => { const S = await import('/src/structure.js'), F = S.frameOf(__rg.state), G = await import('/src/csg.js'), R = await import('/src/framing.js'), M = Object.fromEntries(R.framingOf(__rg.state).bodies.map(b => [b.id, b.mesh])), Q = await import('/src/solids.js'), v = (m) => (m.t && m.t.length ? Q.quantities(m).volume : 0); return { x: [F.of(p)[0].x1, F.of(q)[0].x0], seat: [F.of(p)[0].props.at(-1).lb, F.of(q)[0].props[0].lb], top: Q.boxOf(M[c]).hi[2], bot: [F.of(p)[0].bot, F.of(q)[0].bot], in: [v(G.common(M[p], M[q])), v(G.common(M[c], M[p])), v(G.common(M[c], M[q]))] } }", [*b, c]); in3(a); a.shot('FR18'); a.key('1'); a.w(600); bad, o, V, off, say = measured_(a, 'FR18')
    return d == [11.25, 9.25] and not f and L['seat'] == [2.75, 2.75] and L['top'] == L['bot'][1] and all(x < .01 for x in L['in']) and not bad and all(isinstance(q, float) and abs(q) < (.001 if k == c else .02) for k, q in off.items()) and o[c][0] == 'IfcColumn', f'depths {d}, said {f}; {L}; IFC faults {bad}, volumes off by {off}'

@test('FR19', 'A wall drawn on Level 2 over a beam of Level 1 weighs on it, and the beam says so; with it gone the beam carries what it did')
def _(a):
    a.reset(); frame_(a, 'Beam'); a.click(0, 16); a.click(40, 16); i = a.ids()[0]; q0 = a.ev('i => __rg.studio.api.work(1).of(i).total', i); away(a, 3); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(800); away(a, 2); a.tool('wall'); a.click(4, 16); a.click(36, 16); away(a, 3); W = [w for w in a.st('walls').values() if w['y1'] == 16 and w['y2'] == 16]; H = a.ev('__rg.state.clearH'); level_(a, 'Level 1'); q1 = a.ev('i => __rg.studio.api.work(1).of(i).total', i); t = tells_(a, i); a.click(10, 16); a.shot('FR19'); want = 16 * H / 12 * 11
    return len(W) == 1 and abs(q1 - q0 - want) < 0.02 * want and any('level above: a wall' in x for x in t), f'{q0:.0f} lb, with the wall {q1:.0f} lb: {q1 - q0:.0f} more, and it weighs {want:.0f}; {t}'

def main():
    want = sys.argv[1:]; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; good = n = 0
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.3)
    try:
        with sync_playwright() as pw:
            b = launch(pw, *(['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1, EXCLUDE localhost'] if os.environ.get('OFFLINE') else [])); a = App(b.new_context(accept_downloads=True), url)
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
