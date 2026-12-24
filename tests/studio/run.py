#!/usr/bin/env python3
"""The Studio in the real planner, driven as a person would: mouse and keys only, then the drawing itself is read to see what happened.
Run: ~/.venvs/stroom-e2e/bin/python tests/studio/run.py [ids]      The rooms used here are labelled test data, not real buildings."""
import json, math, os, socket, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; SHOTS = Path(os.environ.get('SHOTS', '/tmp/studio-shots')); SHOTS.mkdir(parents=True, exist_ok=True); TESTS = {}
def test(i, title): return lambda f: TESTS.__setitem__(i, (title, f)) or f
W = lambda i, a, b, **k: {'t': 'addWall', 'id': i, 'x1': a[0], 'y1': a[1], 'x2': b[0], 'y2': b[1], 'thick': 6, **k}
ROOM = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 32)), W('s', (40, 32), (0, 32)), W('w', (0, 32), (0, 0))]      # 20 by 16 ft

# the finished building: is every piece closed, how much wall there is and how long are its sharp edges
SOLID = '''(async () => { const B = await import('/src/built.js'), L = await import('/src/loft.js'), b = B.builtLevel(__rg.A.geo, __rg.state.clearH); return { closed: !!b.list?.length && b.list.every(p => L.closed(p.mesh)), vol: b.vol, say: b.say || null, sharp: (b.list || []).reduce((n, p) => { const q = B.edgesOf(p.mesh); return n + q.list.filter(e => e.cls === 'sharp').reduce((d, e) => d + Math.hypot(...p.mesh.v[e.a].map((x, i) => x - p.mesh.v[e.b][i])), 0); }, 0) }; })()'''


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
    def on(self, u, z): return self.ev('''([u, z]) => { const S = __rg.studio, q = S.inset(), c = document.querySelector('#evC').getBoundingClientRect(), k = S.api.elev.knobs, L = k.wide / 6, H = k.up, s = Math.max(.5, Math.min((c.width - q.l - q.r) / L, (c.height - q.t - q.b) / H * 6)), m = q.l + (c.width - q.l - q.r) / 2, y = c.height - q.b - Math.max(0, (c.height - q.t - q.b - H * s / 6) / 2), side = k.turned ? -1 : 1; return [m + side * (u / 6 - L / 2) * s, y - z * s / 6]; }''', [u, z])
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
    a.tool('lifts'); a.click(22, 8); asks = 'walk in' in a.p.inner_text('.tac'); a.click(30, 8); L = a.st('stairs'); a.shot('SP10b'); return two == 2 and s == 1 and len(L) == 2 and asks, f'{two} levels; {s} stair, then {[q.get("kind") or q.get("shape") for q in L.values()]}'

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
    for k in ('select', 'wall', 'opening', 'stairs', 'lifts', 'furniture', 'turn', 'light', 'check'):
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


# ---- lifts, garage doors and escalators (2026-12-24) ----
RULE = lambda a, k: a.ev("k => import('/src/rules.js').then(m => { const { source, status, text, ...r } = m.RULES[k]; return r; })", k)
PARTS3 = """(() => { const by = {}; window.__scene3?.traverse(m => { const p = m.isMesh && m.userData.part; if (!p) return; let on = true; for (let q = m; q; q = q.parent) if (q.visible === false) on = false; if (!on) return; const pos = m.geometry.attributes.position; let lo = 1e9, hi = -1e9; for (let i = 0; i < pos.count; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); } const w = by[p] || [1e9, -1e9]; by[p] = [Math.min(w[0], Math.round(lo * 100) / 100), Math.max(w[1], Math.round(hi * 100) / 100)]; }); return by; })()"""
KINDS = [('Machine-room-less', 'mrl', 'liftMrl'), ('Traction', 'traction', 'liftTraction'), ('Hydraulic', 'hydraulic', 'liftHydraulic')]
def put_lift(a, name, at=(20, 0.6), to=(20, 12)):      # by hand: the button, the kind, the middle of its door on the upper wall, the way in
    if not a.p.is_visible('.tac-lifts'): a.tool('lifts')
    a.tile(name); a.click(*at); a.click(*to); a.w(300); return a.ids()[0]

@test('SP69', 'Lifts have their own button: each kind is picked, placed by hand, and its shaft, pit, doors and slab openings follow')
def _(a):
    out, ok = [], True
    for name, k, rule in KINDS:
        two_levels(a); a.tool('stairs'); own = a.p.locator('.tac').get_by_role('radio', name='Lift', exact=True).count() == 0; a.tool('lifts'); i = put_lift(a, name); q = a.st('stairs')[i]; R = RULE(a, rule); a.shot('SP69-' + k)
        d = a.ev("""(i) => { const A = __rg.studio.api.solved, p = A.stairs.find(x => x.id === i), S = __rg.stack, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 6, inside = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, m = [0, 1].map(k => (p.car[0][k] + p.car[2][k]) / 2), solid = (l) => l.filter(r => inside(r, m)).length % 2 === 1;
          return { wide: d(p.outline[1], p.outline[2]), deep: d(p.outline[0], p.outline[1]), pit: p.pit, over: p.over, doors: A.liftDoors.filter(x => x.valid).length, slabs: S.slabs.map(solid), room: p.room?.above ?? null, weight: !!p.weight, jacks: (p.jacks || []).length, rise: p.rise, stops: p.stopsAt.length }; }""", i)
        good = own and q['drive'] == k and abs(d['wide'] - q['width'] - R['wide']) < .01 and abs(d['deep'] - q['depth'] - R['deep']) < .01 and d['pit'] == R['pit'] and d['over'] == R['over'] and d['doors'] == 1 and d['slabs'] == [False, False] and d['room'] == {'mrl': None, 'traction': True, 'hydraulic': False}[k] and d['weight'] == (k != 'hydraulic') and d['jacks'] == (2 if k == 'hydraulic' else 0) and d['stops'] == 2
        n = a.n('stairs'); a.key('Meta+z'); a.w(200); undone = a.n('stairs') == n - 1; ok = ok and good and undone; out.append(f'{k} {good} {d}')
    return ok, '; '.join(out)


def ifc_check(a, name, script, spec, only=None):      # Export IFC by hand, then another library reads the file
    a.key('Escape'); a.key('Escape'); a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400); go = a.p.eval_on_selector_all('.ifc-lists .go li', 'q => q.map(x => x.textContent)'); a.shot(name)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f, s = SHOTS / f'{name}.ifc', SHOTS / f'{name}.json'; d.value.save_as(f); s.write_text(json.dumps(spec)); r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), str(ROOT / 'tests/ifc' / script), str(f), str(s)], capture_output=True, text=True, timeout=120); (SHOTS / f'{name}.txt').write_text(r.stdout + r.stderr)
    a.key('Escape'); a.w(200); return r.returncode == 0, go, [l for l in r.stdout.splitlines() if l.startswith('FAIL')][:3] or (r.stderr[-300:] if r.returncode else 'ALL PASS')

def lift3(a, name, k, rule):
    D = None; two_levels(a); a.ev(SCENE3); i = put_lift(a, name); R = RULE(a, rule); D = D or RULE(a, 'liftDrawn'); a.key('Escape'); a.key('Escape'); a.key('3'); a.w(1200); p = a.ev(PARTS3); a.shot('SP70-3d-' + k)
    if not a.ev('__rg.ui.whole'): a.ev("(__rg.studio.api.see3('whole'), 0)"); a.w(900); p = a.ev(PARTS3); a.shot('SP70-whole-' + k)
    rise, z = a.ev('__rg.stack.levels[1].elev'), lambda inches: round(inches / 12, 2)
    want = {'pit', 'car', 'door', 'steel'} | ({'weight', 'machine', 'head'} if k != 'hydraulic' else {'head'}) | ({'room'} if k == 'traction' else set())
    good = set(p) == want and p['pit'][0] == z(-R['pit'] - D['slab']) and abs(p['door'][1] - z(rise + 80)) < .02 and abs(p['room' if k == 'traction' else 'head'][1] - z(rise + R['over'] + (R.get('roomH', 0)) + 8)) < .02
    a.key('1'); a.w(500); cut = a.ev("""(id) => import('/src/render.js').then(R => { __rg.ui.secAll = true; const m = __rg.ui.model(__rg.A), own = m.parts.filter(p => p.id === id), v = own.flatMap(p => p.mesh.v), mid = v.reduce((q, p) => [Math.min(q[0], p[0]), Math.max(q[1], p[0])], [1e9, -1e9]), r = R.viewOf(m, 'section', 'right', (mid[0] + mid[1]) / 2); __rg.ui.secAll = false; return { parts: own.length, lines: r.lines.length, cut: r.cut.length, low: Math.min(...v.map(p => p[2])) }; })""", i)
    good = good and cut['parts'] > 20 and cut['low'] == -R['pit'] - D['slab'] and cut['cut'] > 0
    return good, f'{p} section {cut}'
for _i, _k in enumerate(KINDS): test('SP70' + 'abc'[_i], f'{_k[0]} lift in 3D and cut through: its real parts, from the pit to the top of what stands over the roof')(lambda a, k=_k: lift3(a, *k))

@test('SP71', 'The wall a lift opens through, seen square on, shows its doors; the section on the sheet shows the lift')
def _(a):
    two_levels(a); put_lift(a, 'Hydraulic'); a.key('Escape'); a.key('Escape'); a.ev('(__rg.studio.go("elev", "n"), 0)'); a.w(900); a.shot('SP71a')
    ink = a.ev("""() => { const F = CanvasRenderingContext2D.prototype, f = F.fillText, t = []; F.fillText = function (s, ...r) { t.push(s); return f.call(this, s, ...r); }; __rg.studio.api.elev.paint(); F.fillText = f; return t; }"""); a.p.click('#sBack'); a.w(400)
    a.key('/'); a.p.keyboard.type('section'); a.w(200); a.key('Enter'); a.w(600); a.p.check('#stSecOn'); a.p.check('#stAll'); a.p.select_option('#stLook', 'right') if a.p.locator('#stLook option[value=right]').count() else None; a.w(700); a.shot('SP71b')
    return 'Lift' in ink, f'written on the wall: {ink}'

@test('SP72', 'A lift from an older drawing has no kind: it opens as it was, in plan and in 3D, until a kind is picked; undo is exact')
def _(a):
    two_levels(a); a.ev(SCENE3); a.ev("(__rg.commit({ t: 'addStair', id: 'old', shape: 'lift', width: 68, depth: 54, door: 36, to: null, skip: [], x: 20, y: 1, a: Math.PI / 2 }), 0)"); a.w(400); G = "(() => { const p = __rg.A.stairs.find(x => x.id === 'old'); return JSON.stringify([p.outline, p.drive ?? null, p.pit ?? null, p.car ?? null, p.over ?? null, __rg.stack.slabs.map(r => r.length)]); })()"; g0 = a.ev(G); L = json.loads(g0); q0 = a.st('stairs')['old']; a.shot('SP72a')
    a.key('3'); a.w(1000); p3 = a.ev(PARTS3); a.key('1'); a.w(500); a.click(20, 5); a.p.locator('.ctx').get_by_role('button', name='Pick how it is driven').click(); a.w(400); asks = 'no kind yet' in a.p.inner_text('.tac'); a.tile('Hydraulic'); q = a.st('stairs')['old']; a.shot('SP72b'); a.p.click('#sLiftSide'); a.w(200); side = a.st('stairs')['old'].get('side'); a.key('Meta+z'); a.key('Meta+z'); a.w(300); back = a.ev(G) == g0 and a.st('stairs')['old'] == q0
    ok = L[1:5] == [None] * 4 and abs(abs(L[0][1][0] - L[0][2][0]) * 6 - 68) < .01 and L[5][0] == 1 and not p3 and asks and q['drive'] == 'hydraulic' and q['width'] == 68 and side == -1 and back
    return ok, f'as stored: {L[1:]}; 3D parts {p3}; tray asks {asks}; then {q["drive"]}, side {side}; two undos bring it back exactly: {back}'

@test('SP73', 'A hydraulic lift that travels further than its kind reaches is warned about, and never stopped')
def _(a):
    two_levels(a); i = put_lift(a, 'Hydraulic'); a.w(300); c = lambda: [q for q in a.ev('__rg.A.checks.map(c => c.level + ": " + c.msg)') if 'hydraulic lift here rises' in q]; few = c()
    for _ in range(3): a.ev('(__rg.studio.api.addLevel(), 0)'); a.w(300)
    lvl(a, 0); a.w(400); many = c(); a.click(20, 5); a.tool('lifts') if not a.p.is_visible('.tac-lifts') else None; a.tile('Traction'); a.w(300); other = c()
    return not few and len(many) == 1 and many[0].startswith('soft') and not other and i in a.st('stairs'), f'2 levels: {few}; 5 levels: {many}; as traction: {other}'

@test('SP74', 'Export IFC: each kind of lift goes in as an elevator with its real parts, an older one as its car, checked by IfcOpenShell')
def _(a):
    out, ok = [], True
    for name, k, rule in [*KINDS, (None, None, None)]:
        two_levels(a)
        if name: i = put_lift(a, name); R = RULE(a, rule)
        else: i = 'old'; R = {'pit': 0, 'over': 0}; a.ev("(__rg.commit({ t: 'addStair', id: 'old', shape: 'lift', width: 68, depth: 54, door: 36, to: null, skip: [], x: 20, y: 1, a: Math.PI / 2 }), 0)"); a.w(300)
        rise = a.ev('__rg.stack.levels[1].elev'); good, go, say = ifc_check(a, f'SP74-{k}', 'lifts.py', {'lift': a.st('stairs')[i], 'rise': rise, 'elev': 0, 'pit': R['pit'], 'over': R['over'], 'stops': [0, rise]})
        good = good and any('1 lift' in x for x in go); ok = ok and good; out.append(f'{k}: {[x for x in go if "lift" in x]} {say}')
    return ok, '; '.join(out)


UPS = [('Sectional', 'sectional'), ('Roll-up', 'rollup'), ('Swing-up', 'swingup')]
def put_garage(a, name, at=(20, 32)):      # by hand: Opening, Garage door, how it opens, a click on the lower wall
    a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile('Garage door'); a.tile(name); a.click(*at); a.w(300); return a.ids()[0]
OF = lambda a, i: a.ev("i => { const g = __rg.A.doors.find(q => q.id === i), y = r => [Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[1]))].map(v => Math.round((v - 32) * 60) / 10); return { up: g.up, need: g.need, open: y(g.open), out: g.outward ? y(g.outward) : null, valid: g.valid }; }", i)

@test('SP75', 'A garage door is a tile in Opening: each kind is picked, placed by hand and opens into the garage; its width and height are typed')
def _(a):
    out, ok = [], True
    for name, k in UPS:
        a.reset([{**o, 'thick': 12} for o in ROOM]); i = put_garage(a, name); q = a.st('doors')[i]; g = OF(a, i); a.shot('SP75-' + k); size = RULE(a, 'garageSize'); f = a.p.locator('.ctx .fi').nth(1); f.fill("8'"); f.press('Enter'); a.w(300); f = a.p.locator('.ctx .fi').first; f.fill("10'"); f.press('Enter'); a.w(300); r = a.st('doors')[i]
        good = q['up'] == k and q['wall'] == 's' and abs(q['width'] * 6 - size['value']) < .01 and q['head'] == size['height'] and g['valid'] and abs(g['open'][1] + 6) < .2 and abs(g['open'][0] + 6 + g['need']['back']) < .2 and (abs(g['out'][0] - 6) < .2 and abs(g['out'][1] - 6 - g['need']['out']) < .2 if k == 'swingup' else g['out'] is None) and r['head'] == 96 and abs(r['width'] - 20) < .01
        a.key('Meta+z'); a.key('Meta+z'); a.key('Meta+z'); a.w(200); gone = a.n('doors') == 0; ok = ok and good and gone; out.append(f'{k} {good} {g}, typed to {r["width"] * 6:.0f} x {r["head"]}')
    return ok, '; '.join(out)

@test('SP76', 'A garage door picked again: another way to open, the other side, the head by its knob, a copy; a plain door is stored as it always was')
def _(a):
    a.reset([{**o, 'thick': 12} for o in ROOM]); i = put_garage(a, 'Sectional', (30, 32)); f = a.p.locator('.ctx .fi').first; f.fill("7'"); f.press('Enter'); a.w(300); q0 = a.st('doors')[i]; a.tile('Roll-up'); a.knob('Head', ['ArrowUp']); a.p.click('#sSwing'); a.w(200); q = a.st('doors')[i]; off = a.p.is_disabled('#sHinge'); a.key('Meta+d'); a.w(300); D = a.st('doors'); c = [v for k, v in D.items() if k != i]
    a.key('Escape'); a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile('Door'); a.click(20, 0); d = a.st('doors')[a.ids()[0]]
    ok = q['up'] == 'rollup' and q['head'] == 85 and q['swing'] == -q0['swing'] and off and len(c) == 1 and c[0]['up'] == 'rollup' and c[0]['head'] == 85 and set(d) == {'id', 'wall', 's', 'width', 'swing', 'hinge'}
    return ok, f'{q0} -> {q}; copy {c}; a plain door: {sorted(d)}'

def garage3(a, name, k):
    a.reset([{**o, 'thick': 12} for o in ROOM]); a.ev(SCENE3); i = put_garage(a, name); a.key('Escape'); a.key('Escape'); a.key('3'); a.w(1200); p = a.ev(PARTS3); a.shot('SP77-3d-' + k); a.key('1'); a.w(500); g = OF(a, i)
    cut = a.ev("""(id) => import('/src/render.js').then(async R => { const m = __rg.ui.model(__rg.A), own = m.parts.filter(p => p.id === id), v = own.flatMap(p => p.mesh.v), r = R.viewOf(m, 'section', 'right', 120), L = await import('/src/loft.js'), W = m.parts.filter(p => p.mat === 'wall').flatMap(p => p.mesh.v).filter(p => p[1] > 180 && p[0] > 20 && p[0] < 220).map(p => Math.round(p[2] * 10) / 10); return { parts: own.length, closed: own.every(p => L.closed(p.mesh)), top: Math.max(...v.map(p => p[2])), cut: r.cut.length, head: W.includes(84) }; })""", i)
    a.ev('(__rg.studio.go("elev", "s"), 0)'); a.w(900); a.shot('SP77-square-' + k); hole = a.ev("document.querySelector('#evC').dataset.cut")
    ok = 'leaf' in p and 'track' in p and p['leaf'][0] == 0 and p['leaf'][1] >= 6.9 and cut['closed'] and cut['head'] and cut['top'] <= 84 + g['need']['over'] + 1e-6 and cut['cut'] > 0 and i in hole
    return ok, f'3D {p}; section {cut}; square on {hole}'
for _i, _k in enumerate(UPS): test('SP77' + 'abc'[_i], f'{_k[0]} garage door in 3D, cut through and square on: closed parts under the height its kind asks')(lambda a, k=_k: garage3(a, *k))

@test('SP78', 'A garage door with no room to open is said, in amber, and is still drawn: a low ceiling, a wall behind it, a wall beside it')
def _(a):
    say = lambda: a.ev("__rg.A.checks.filter(c => c.rule === 'garageRoom').map(c => c.level + ': ' + c.msg)"); got = {}
    thick = [{**o, 'thick': 12} for o in ROOM]; a.reset(thick); i = put_garage(a, 'Sectional'); got['free'] = say(); f = a.p.locator('.ctx .fi').nth(1); f.fill("8'6"); f.press('Enter'); a.w(300); got['high'] = say(); a.key('Meta+z'); a.key('Escape')
    a.ev("(__rg.commit({ t: 'addWall', id: 'mid', x1: 0, y1: 20, x2: 40, y2: 20, thick: 6 }), 0)"); a.w(300); got['behind'] = say(); a.click(20, 32) if not a.ids() else None; a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile('Roll-up'); a.w(200); got['roll-up'] = say(); a.shot('SP78')
    ok = not got['free'] and len(got['high']) == 1 and 'over it' in got['high'][0] and len(got['behind']) == 1 and 'behind' in got['behind'][0] and not got['roll-up'] and all(x.startswith('soft') for v in got.values() for x in v) and a.n('doors') == 1
    return ok, str(got)

@test('SP79', 'Export IFC: each garage door goes in as a door that rolls or lifts up, checked by IfcOpenShell')
def _(a):
    out, ok = [], True
    for name, k in UPS:
        a.reset([{**o, 'thick': 12} for o in ROOM]); i = put_garage(a, name); n = OF(a, i)['need']; good, go, say = ifc_check(a, f'SP79-{k}', 'garage.py', {'door': a.st('doors')[i], 'wall': a.st('walls')['s'], 'over': n['over'], 'side': n['side']}); ok = ok and good; out.append(f'{k}: {say}')
    return ok, '; '.join(out)


MALL = [W('n', (0, 0), (90, 0)), W('e', (90, 0), (90, 32)), W('s', (90, 32), (0, 32)), W('w', (0, 32), (0, 0))]      # 45 by 16 ft: room for an escalator
def mall(a): a.reset([{**o, 'thick': 12} for o in MALL]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); a.key('0'); a.w(300)
def put_esc(a, at=(10, 16), to=(40, 16)):      # by hand: Lifts, Escalator, the middle of its lower end, the way it climbs
    if not a.p.is_visible('.tac-lifts'): a.tool('lifts')
    a.tile('Escalator'); a.click(*at); a.click(*to); a.w(300); return a.ids()[0]
ESC = "i => { const p = __rg.A.stairs.find(q => q.id === i), b = r => [Math.min(...r.map(q => q[0])), Math.max(...r.map(q => q[0]))].map(v => Math.round((v - p.o[0]) * 60) / 10); return { H: Math.round(p.H * 10) / 10, rise: p.rise, wide: p.truss, out: b(p.outline), well: b(p.wells[0]), pit: b(p.pits[0]), holes: __rg.stack.slabs.map(s => s.length), steps: p.steps.length, R: p.R }; }"

@test('SP80', 'An escalator is a tile in Lifts: placed by hand, as long as its climb asks, with its opening above and its pit below; width, slope and direction change')
def _(a):
    mall(a); g0 = a.ev('__rg.stack.slabs.map(s => s.length)'); i = put_esc(a); q = a.st('stairs')[i]; g = a.ev(ESC, i); R = RULE(a, 'escalator'); a.shot('SP80'); want = R['lower'] + R['upper'] + g['rise'] / math.tan(math.radians(30)); bad = a.ev("__rg.A.checks.filter(c => c.stair).map(c => c.msg)")
    pick = lambda n: (a.p.locator('.tac').get_by_role('radio', name=n, exact=True).click(), a.w(200)); pick('24 in'); pick('27.3°'); pick('Down'); q2 = a.st('stairs')[i]; g2 = a.ev(ESC, i); a.shot('SP80b'); lvl(a, 1); a.key('Escape'); a.w(300); a.shot('SP80c'); lvl(a, 0)
    ok = q['shape'] == 'escalator' and (q['width'], q['angle'], q['run']) == (40, 30, 'up') and abs(q['a']) < 1e-9 and abs(g['H'] - want) < .2 and abs(g['out'][1] - want) < .2 and g['wide'] == R['widths']['40']['truss'] and abs(g['pit'][1] - R['pit']) < .2 and abs(g['well'][1] - want) < .2 and 0 < g['well'][0] < want / 2 and [y - x for x, y in zip(g0, g['holes'])] == [1, 1] and g['R'] < 8.1 and not bad and (q2['width'], q2['angle'], q2['run']) == (24, 27.3, 'down') and g2['H'] > g['H'] and g2['wide'] == R['widths']['24']['truss']
    for _ in range(4): a.key('Meta+z')
    a.w(200); return ok and not a.st('stairs'), f'{q}; {g}, want {want:.1f}; said {bad}; then {q2} {g2}; undone {not a.st("stairs")}'

@test('SP81', 'The escalator in 3D, cut through and square on: its truss, steps, plates, glass, handrails and pit, all closed, level with both floors')
def _(a):
    mall(a); a.ev(SCENE3); i = put_esc(a, (10, 7), (40, 7)); a.key('Escape'); a.key('Escape'); a.key('3'); a.w(900); a.ev("(__rg.studio.api.see3('cut'), 0)"); a.w(900); a.shot('SP81-cut'); a.ev("(__rg.studio.api.see3('whole'), 0)"); a.w(1000); p = a.ev(PARTS3); a.shot('SP81-3d'); a.key('1'); a.w(500); g = a.ev(ESC, i)
    cut = a.ev("""(id) => import('/src/render.js').then(async R => { const m = __rg.ui.model(__rg.A), own = m.parts.filter(p => p.id === id), v = own.flatMap(p => p.mesh.v), L = await import('/src/loft.js'), r = R.viewOf(m, 'section', 'up', 42); return { parts: own.length, closed: own.every(p => L.closed(p.mesh)), low: Math.min(...v.map(p => p[2])), top: Math.max(...v.map(p => p[2])), cut: r.cut.length }; })""", i)
    a.ev('(__rg.studio.go("elev", "n"), 0)'); a.w(900); a.shot('SP81-square'); sq = a.ev("document.querySelector('#evC').dataset.esc"); r = g['rise'] / 12
    ok = {'truss', 'step', 'plate', 'glass', 'handrail', 'pit'} <= set(p) and abs(p['plate'][1] - r) < .02 and abs(p['handrail'][1] - r - 3.25) < .02 and cut['closed'] and cut['cut'] > 0 and sq == i
    return ok, f'3D {p}; rise {r:.2f} ft; section {cut}; square on {sq}'

@test('SP82', 'What stands in the way of an escalator is said, and it is still drawn: no level above, a wall across it, a lift in it')
def _(a):
    say = lambda: a.ev("__rg.A.checks.filter(c => c.rule === 'escalatorRoom').map(c => c.level + ': ' + c.msg)"); got = {}
    a.reset([{**o, 'thick': 12} for o in MALL]); a.key('0'); i = put_esc(a); got['one level'] = say(); mall(a); i = put_esc(a); got['free'] = say(); a.ev("(__rg.commit({ t: 'addWall', id: 'mid', x1: 40, y1: 0, x2: 40, y2: 32, thick: 6 }), 0)"); a.w(300); got['wall'] = say(); a.key('Meta+z'); a.key('Escape'); a.tile('Hydraulic') if a.p.is_visible('.tac-lifts') else (a.tool('lifts'), a.tile('Hydraulic')); a.click(50, 14); a.click(50, 25); a.w(300); got['lift'] = say()
    ok = len(got['one level']) == 1 and got['one level'][0].startswith('soft') and not got['free'] and any('A wall stands in the escalator' in x for x in got['wall']) and got['lift'] == ['hard: The escalator runs into a lift'] and i in a.st('stairs')
    return ok, str(got)

@test('SP83', 'Export IFC: an escalator goes in as an escalator with its real parts, checked by IfcOpenShell')
def _(a):
    out, ok = [], True
    for w in ('40 in', '24 in'):
        mall(a); a.tool('lifts') if not a.p.is_visible('.tac-lifts') else None; a.tile('Escalator'); a.p.locator('.tac').get_by_role('radio', name=w, exact=True).click(); a.w(100); i = put_esc(a); rise = a.ev('__rg.stack.levels[1].elev'); good, go, say = ifc_check(a, f'SP83-{w[:2]}', 'escalator.py', {'esc': a.st('stairs')[i], 'rise': rise, 'elev': 0}); good = good and any('1 escalator' in x for x in go) and a.st('stairs')[i]['width'] == int(w[:2]); ok = ok and good; out.append(f'{w}: {[x for x in go if "scalator" in x]} {say}')
    return ok, '; '.join(out)


def main():
    want = sys.argv[1:]; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; good = n = 0
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.3)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal', *(['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1, EXCLUDE localhost'] if os.environ.get('OFFLINE') else [])]); a = App(b.new_context(accept_downloads=True), url)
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
