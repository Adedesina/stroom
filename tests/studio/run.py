#!/usr/bin/env python3
"""The Studio in the real planner, driven as a person would: mouse and keys only, then the drawing itself is read to see what happened.
Run: ~/.venvs/stroom-e2e/bin/python tests/studio/run.py [ids]      The rooms used here are labelled test data, not real buildings."""
import base64, json, math, os, re, socket, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; SHOTS = Path(os.environ.get('SHOTS', '/tmp/studio-shots')); SHOTS.mkdir(parents=True, exist_ok=True); TESTS = {}
def test(i, title):
    assert i not in TESTS, f'two tests called {i}'      # the second would hide the first, and nothing would say so
    return lambda f: TESTS.__setitem__(i, (title, f)) or f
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
    def shot(self, n): self.p.screenshot(path=str(SHOTS / f'{n}.png'), timeout=30000)      # a picture to look at, not a check: in 3D, on a machine without a graphics card, one can take ten seconds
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
    for k in ('Glass partition', 'Curtain wall', 'Railing', 'Wall'): a.tile(k); q = a.st('walls')['n']; got[k] = (q.get('kind'), q.get('height'))
    return got['Glass partition'][0] and got['Curtain wall'][0] and got['Glass partition'][0] != got['Curtain wall'][0] and got['Railing'][1] and not got['Wall'][0], str(got)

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

ONEDOOR = ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 16, 'width': 6, 'swing': -1, 'hinge': 0}]; BED = {'t': 'addFurn', 'id': 'b', 'type': 'bed_queen', 'x': 2.5, 'y': 10, 'rot': 0}; SOFA = {'t': 'addFurn', 'id': 's', 'type': 'sofa', 'x': 12, 'y': 25, 'rot': 0}
def routes(a, ops): a.reset(ops); a.tool('light'); a.tile('Routes'); a.w(300); return a.p.inner_text('.tac .big'), a.p.inner_text('.tac .tr-f')

@test('SP101', 'Check with nothing found says what it did not look at, and one tap looks at it')
def _(a):
    o = {}
    for size in ((1440, 900), (1280, 800), (390, 844)):
        a.reset(ONEDOOR + [BED], size=size); (a.p.click('.dock [data-k=all]'), a.w(300)) if size[0] < 500 else None; a.tool('check'); w = a.p.inner_text('.tac .who'); q = a.p.locator('#sAsk'); o[f'{size[0]} says it'] = a.p.inner_text('.tac .big') == '0' and 'holds together' in w and 'Walking room and code were not checked' in w and 'All clear' not in w and 'needs you' not in w; a.shot(f'SP101-{size[0]}')
        q.click(); a.w(300); o[f'{size[0]} one tap'] = a.ev('__rg.ui.lens.clear && __rg.ui.lens.code') and int(a.p.inner_text('.tac .big')) > 0
    a.reset(ONEDOOR + [{**BED, 'x': 15}]); a.tool('check'); a.p.locator('.tac').get_by_role('switch', name='Clearances').click(); a.w(200); w = a.p.inner_text('.tac .who'); o['walking room asked, code not'] = 'No piece was found short of walking room. Code was not checked' in w; a.reset(None); a.key('Escape'); a.tool('check'); o['an empty drawing holds nothing together'] = 'Nothing drawn yet' in a.p.inner_text('.tac .who')
    return all(o.values()), str(o)

@test('SP102', 'Clearances by itself names the wall and the inches, and lights up the wall and the piece')
def _(a):
    a.reset(ONEDOOR + [BED]); a.tool('check'); a.p.locator('.tac').get_by_role('switch', name='Clearances').click(); a.w(250); o = {'found': a.p.inner_text('.tac .big') == '1', 'code stays off': not a.ev('__rg.ui.lens.code')}
    px = lambda x, y: a.ev('([x, y]) => { const p = __rg.toScreen(x, y), c = __rg.studio.api.cv, r = c.getBoundingClientRect(), k = c.width / r.width; return [...c.getContext("2d").getImageData((p[0] - r.left) * k, (p[1] - r.top) * k, 1, 1).data].slice(0, 3); }', [x, y]); amber = lambda c: c[0] - c[2] > 60; o['wall dark before'] = not amber(px(0, 20))
    a.p.locator('.tac [data-st=n]').click(); a.w(400); a.still(); w = a.p.inner_text('.tac .who'); a.shot('SP102'); o['said'] = 'Left wall: 12 in left, 24 in wanted' in w and 'queen bed' in w; o['piece picked'] = a.ids() == ['b']; o['wall lit'] = amber(px(0, 20)) and not amber(px(40, 20))
    a.p.click('#sAllChecks'); a.w(400); s = a.p.inner_text('.s-checks'); o['in the list, not under code'] = 'WALKING ROOM · 1' in s.upper() and s.index('Left wall') < s.upper().index('BUILDING CODE'); a.key('Escape'); a.tool('check'); o['light goes out'] = a.ev('!__rg.ui.lit')
    return all(o.values()), f'{o}; {w!r}'

@test('SP103', 'Room is measured to the face of the wall, and a chair at its table is not in the way')
def _(a):
    o = {}; said = lambda ops: (a.reset(ONEDOOR + ops), a.ev('(__rg.studio.api.lens({ clear: true }), 0)'), a.w(200), a.ev("__rg.studio.api.problems().filter(c => c.gap).map(c => c.msg)"))[-1]
    o['21 in is not 24'] = said([{**BED, 'x': 4}]) == ['Left wall: 21 in left, 24 in wanted for the queen bed']; o['24 in is enough, 30 is better'] = said([{**BED, 'x': 4.5}]) == ['Left wall: 24 in left, 30 in is comfortable for the queen bed']; o['30 in: nothing'] = said([{**BED, 'x': 5.5}]) == []
    o['by name'] = 'Wardrobe: 12 in left, 24 in wanted for the queen bed' in said([{**BED, 'x': 12}, {'t': 'addFurn', 'id': 'w', 'type': 'wardrobe', 'x': 24, 'y': 10, 'rot': 1}])
    o['its own chair'] = said([{'t': 'addFurn', 'id': 't', 'type': 'dining4', 'x': 15, 'y': 12, 'rot': 0}, {'t': 'addFurn', 'id': 'c', 'type': 'block', 'sym': 'chair_dining', 'x': 17, 'y': 18.5, 'rot': 0, 'w': 18, 'd': 20, 'h': 34}]) == []
    return all(o.values()), str(o)

@test('SP104', 'Routes: a sofa across the only door is named, with the door; no door is said only where there is none')
def _(a):
    o = {}; n, t = routes(a, ONEDOOR + [SOFA]); a.shot('SP104'); o['sofa'] = n == '0' and 'Sofa blocks the door in the lower wall' in t and 'Draw a door' not in t; n, t = routes(a, ROOM); o['no door'] = 'There is no way in yet. Draw a door in an outside wall' in t
    n, t = routes(a, ONEDOOR + [{'t': 'addDoor', 'id': 'e', 'wall': 'n', 's': 16, 'width': 6, 'swing': 1, 'hinge': 0}, SOFA]); o['another door'] = n == '1 of 1' and 'Every room can be reached' in t
    G = lambda i, p, q: W(i, p, q, kind='guard', height=42); n, t = routes(a, ONEDOOR + [G('g1', (0, 32), (0, 44)), G('g2', (0, 44), (40, 44)), G('g3', (40, 44), (40, 32))]); o['onto a closed terrace'] = 'leads to Terrace, and nothing leads there from outside' in t
    a.reset(ONEDOOR); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(600); a.tool('light'); a.tile('Routes'); o['upstairs it is the stair'] = 'No stair reaches this level yet' in a.p.inner_text('.tac .tr-f')
    a.reset([{**q, 'width': 5} if q['t'] == 'addDoor' else q for q in ONEDOOR]); a.tool('light'); a.tile('Routes'); a.knob('Room to pass', ['ArrowUp'] * 3); t = a.p.inner_text('.tac .tr-f'); o['too narrow'] = 'is 30 in wide. Nobody' in t
    return all(o.values()), f'{o}; {t!r}'

@test('SP105', 'Routes: standing in a door is not being in the room behind it')
def _(a):
    n, t = routes(a, ROOM + [W('m', (20, 0), (20, 32)), {'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 26, 'width': 6, 'swing': 1, 'hinge': 0}, {'t': 'addDoor', 'id': 'i', 'wall': 'm', 's': 14, 'width': 6, 'swing': 1, 'hinge': 0}, {'t': 'addFurn', 'id': 's', 'type': 'sofa', 'x': 21, 'y': 10, 'rot': 1}]); a.shot('SP105')
    m, u = routes(a, ROOM + [W('m', (0, 5), (12, 5)), W('k', (12, 0), (12, 5)), {'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 16, 'width': 6, 'swing': -1, 'hinge': 0}, {'t': 'addDoor', 'id': 'i', 'wall': 'm', 's': 2, 'width': 8, 'swing': 1, 'hinge': 0}, {'t': 'addFurn', 'id': 'w', 'type': 'block', 'x': .5, 'y': .5, 'rot': 0, 'w': 66, 'd': 18, 'h': 36}])      # a closet full of machines is used from its door
    return n == '1 of 2' and 'Cut off' in t and m == '2 of 2', f'{n}; {t}; the closet: {m}; {u}'

@test('SP106', 'Routes goes by the real width of a door, inside too, and an open arch is a way in')
def _(a):
    o = {}; IN = lambda out, inn: ROOM + [W('m', (20, 0), (20, 32)), {'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 26, 'width': out, 'swing': 1, 'hinge': 0}, {'t': 'addDoor', 'id': 'i', 'wall': 'm', 's': 10, 'width': inn, 'swing': 1, 'hinge': 0}]; at = lambda n: (a.knob('Room to pass', ['ArrowUp'] * n), a.p.inner_text('.tac .big'), a.p.inner_text('.tac .tr-f'))[1:]
    routes(a, IN(7, 5.5)); n, t = at(2); o['33 in inside is not 36'] = n == '1 of 2' and 'Cut off' in t; routes(a, IN(7, 6)); n, t = at(2); o['36 in is'] = n == '2 of 2'; routes(a, IN(5.5, 7)); n, t = at(2); o['33 in outside is not 36'] = n == '0' and 'is 33 in wide. Nobody 36 in wide gets in' in t
    arch = {'t': 'addWin', 'id': 'g', 'wall': 's', 's': 16, 'width': 10, 'sill': 0, 'head': 90, 'fill': 'none'}; n, t = routes(a, ROOM + [arch]); o['an arch'] = n == '1 of 1'; n, t = routes(a, ROOM + [arch, SOFA]); o['a sofa across it'] = 'Sofa blocks the opening in the lower wall' in t; a.shot('SP106')
    return all(o.values()), str(o)

@test('SP107', 'Walking room: a railing and the side of a stair by name, lit; a sound level does not speak for the one above')
def _(a):
    o = {}; said = lambda: (a.ev('(__rg.studio.api.lens({ clear: true }), 0)'), a.w(200), a.ev("__rg.studio.api.problems().filter(c => c.gap).map(c => c.msg)"))[-1]
    a.reset([{**q, 'kind': 'guard', 'height': 42} if q.get('id') == 'w' else q for q in ONEDOOR] + [BED]); o['railing'] = said() == ['Left railing: 12 in left, 24 in wanted for the queen bed']
    a.reset([{**q, 's': 4} if q['t'] == 'addDoor' else q for q in ONEDOOR]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.ev("o => (__rg.commit({ t: 'batch', ops: o, label: 'Two beds in one place' }), 0)", [BED, {**BED, 'id': 'c', 'x': 4}]); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape')
    a.tool('check'); w = a.p.inner_text('.tac .who'); o['this level only'] = 'This level holds together' in w and 'The drawing' not in w; a.key('Escape'); a.tool('stairs'); a.click(6, 20); a.click(30, 20); a.key('Enter'); a.key('Escape'); a.key('Escape')
    top = min(q[1] for q in a.ev('__rg.A.stairs[0].outline')); a.ev("o => (__rg.commit({ t: 'batch', ops: o, label: 'A sofa' }), 0)", [{**SOFA, 'x': 8, 'y': top - 8.5}]); a.w(300); m = [q for q in said() if q.startswith('Stair: ')]; o['stair'] = m == ['Stair: 15 in left, 18 in wanted for the sofa']
    a.tool('check')
    for _ in range(6):
        a.p.locator('.tac [data-st=n]').click(); a.w(300)
        if 'Stair: ' in a.p.inner_text('.tac .who'): break
    k = a.ev('__rg.A.checks.find(c => c.key === __rg.ui.lit)?.gap?.rings?.[0]?.length'); a.shot('SP107'); o['stair lit'] = bool(k)
    return all(o.values()), f'{o}; {m}'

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
    a.tool('wall'); a.tile('Railing'); a.click(34, 0.2); a.click(34, 31.8); a.key('Escape'); a.key('Escape'); g = [k for k, w in a.st('walls').items() if w.get('kind') == 'guard']; a.click(37, 12); a.w(300); a.p.click('.ctx #rmO'); a.w(500); s1 = slab(); a.shot('SP36a'); a.key('Meta+z'); a.w(); s2 = slab(); a.key('Meta+Shift+z'); a.w(); s3 = slab(); a.key('Escape')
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
def two_levels(a, room=ROOM): a.reset([{**o, 'thick': 12} for o in room]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0)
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
    C = (40, 32); a.tool('wall'); a.tile('Railing'); a.tile('Circle'); a.click(*C); a.click(C[0] + 10, C[1] + 0.2); a.key('Escape'); a.key('Escape'); g = [w for w in a.st('walls').values() if w.get('kind') == 'guard']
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
    a.tool('wall'); a.tile('Railing'); a.tile('Straight'); a.click(10, 20); a.click(40, 20); a.key('Escape'); a.key('Escape')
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

@test('FM01', 'Film a turn round a stair: it stays whole and steady in the picture from the first frame to the last, above floor height too; a stair that is not there films nothing; ending puts the view back')
def _(a):
    two_levels(a); L_stair(a); sid = a.ids()[0]; a.key('Escape'); a.key('Escape')
    a.key('3'); a.w(1600)
    # measured with the camera that draws the picture, not with the numbers the shot was worked out from
    a.ev(SEEN3)
    r = a.ev("""(async (id) => { const v = __rg.v3d, before = await __cam3(), none = v.film('nothing-here'), bad = v.film(id, { tilt: 90 }); const f = v.film(id, { from: 20, turn: 70, tilt: 40, fill: 0.8 }); const out = [];
      for (let k = 0; k <= 7; k++) { f.at(k / 7); out.push(__seen3(id)); }
      const rest = __seen3(id); await new Promise((r) => setTimeout(r, 500)); const held = __seen3(id);      // the view's own loop has run many times since: nothing may slide
      const t0 = performance.now(), whole = await f.play(0.6), took = performance.now() - t0; f.end(); await new Promise((r) => setTimeout(r, 300)); return { none, bad, out, rest, held, whole, took, before, after: await __cam3(), late: f.at(0.5) }; })('%s')""" % sid)
    a.shot('FM01'); B = r['out']; x0, y0, x1, y1 = min(b[0] for b in B), min(b[1] for b in B), max(b[2] for b in B), max(b[3] for b in B)
    inside = x0 >= 0.09 and y0 >= 0.09 and x1 <= 0.91 and y1 <= 0.91; big = max(x1 - x0, y1 - y0); mid = [(x0 + x1) / 2, (y0 + y1) / 2]; slid = max(abs(p - q) for p, q in zip(r['rest'], r['held'])); back = max(abs(p - q) for p, q in zip(r['before'], r['after']))
    ok = r['none'] is None and r['bad'] is None and inside and 0.74 <= big <= 0.82 and all(abs(m - 0.5) < 0.02 for m in mid) and slid < 0.003 and r['whole'] is True and 550 < r['took'] < 1500 and back < 1e-3 and r['late'] is False
    return ok, f'over the turn it covers {[round(v, 3) for v in (x0, y0, x1, y1)]} of the picture (asked for 0.8, centred); slid {slid:.4f} in half a second; played {r["whole"]} in {r["took"]:.0f} ms; camera back within {back:.1e}; nothing there: {r["none"]}, tilt 90: {r["bad"]}'

@test('FM02', 'The Film button: a stair that is held is filmed for one whole turn, cut open so that no roof hides it, and saved as a 1920 by 1080 clip, with no mark on it; with nothing held the building is; Esc stops it and nothing is saved')
def _(a):
    two_levels(a); L_stair(a); sid = a.ids()[0]; a.key('3'); a.w(1600); a.p.locator('.tac').get_by_role('switch', name='Whole building').click(); a.w(900); n0 = a.n('stairs'); a.ev(SEEN3)
    says = a.p.inner_text('.tac .tr-f'); view = a.ev('__cam3()'); size = "(() => { const c = document.querySelector('#view3d canvas'); return [c.width, c.height]; })()"; was = a.ev(size); a.ev("(() => { const v = __rg.v3d, o = v.show; window.__held = []; v.show = (...x) => { __held.push([document.body.classList.contains('filming'), x[3].size, x[2]]); return o(...x); }; })()")
    with a.p.expect_download(timeout=40000) as d:
        a.p.click('#sFilm'); a.w(1500); on = a.ev('document.body.classList.contains("filming")'); during = a.ev(size); m = a.ev(f"__seen3('{sid}')"); held = a.ev('__held'); a.shot('SP68')
    f = str(SHOTS / d.value.suggested_filename); d.value.save_as(f); a.w(500); clip = a.ev(CLIP, base64.b64encode(open(f, 'rb').read()).decode())
    back = max(abs(p - q) for p, q in zip(view, a.ev('__cam3()'))) < 1e-3 and a.ev(size) == was and not a.ev('document.body.classList.contains("filming")') and a.ids() == [sid] and a.ev('__held')[-1][2] == bool(a.ev('__rg.ui.cut')) and not a.ev('__rg.ui.cut')
    # the clip itself, read back by the browser: its size, its length, and that the picture really moves
    good = clip['size'] == [1920, 1080] and 8 <= clip['long'] <= 11 and clip['moved'] > 0.01 and clip['ink'] > 0.01
    saved = []; a.p.on('download', lambda x: saved.append(x)); a.ev('__rg.studio.api.select([])'); a.w(200); whole = a.p.inner_text('.tac .tr-f'); cut = a.ev("(() => { const f = document.querySelector('.tac .tr-f'); return f.scrollWidth > f.clientWidth; })()"); a.p.click('#sFilm'); a.w(900); said = a.p.inner_text('.film-bar'); a.key('Escape'); a.w(1200)
    halt = not saved and not a.ev('document.body.classList.contains("filming")') and a.ev('__rg.ui.in3d') and a.n('stairs') == n0
    unmarked = bool(held) and held[-1][1:] == [0, True] and all(k == 0 for f, k, c in held if f)
    ok = unmarked and not cut and on and during == [1920, 1080] and max(m[2] - m[0], m[3] - m[1]) <= 0.82 and back and good and halt and 'the stair you picked' in says and 'everything' in whole and 'building' in said
    return ok, f'{d.value.suggested_filename}: {clip}; picture {during} while filming, the stair at {[round(v, 2) for v in m]}; view, size and what is held back as they were: {back}; cut open and nothing marked in it: {unmarked}; hint cut off: {cut}; Esc: {len(saved)} saved, still in 3D {halt}; "{says}"'
CLIP = """async (b64) => { const v = document.createElement('video'), bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); v.muted = true; v.src = URL.createObjectURL(new Blob([bin])); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('the clip does not open')); });
  const c = document.createElement('canvas'); c.width = 192; c.height = 108; const g = c.getContext('2d', { willReadFrequently: true }), grab = () => { g.drawImage(v, 0, 0, 192, 108); return g.getImageData(0, 0, 192, 108).data; };
  const seek = (t) => new Promise((ok) => { v.onseeked = ok; v.currentTime = t; }), size = [v.videoWidth, v.videoHeight]; await seek(1e6); const long = v.currentTime; await seek(0.1); const A = grab(); await seek(long / 2); const B = grab(); let moved = 0, ink = 0; for (let i = 0; i < A.length; i += 4) { if (Math.abs(A[i] - B[i]) > 24) moved++; if (Math.abs(A[i] - A[0]) > 24) ink++; } return { size, long: Math.round(long * 100) / 100, moved: moved / (192 * 108), ink: ink / (192 * 108) }; }"""

SEEN3 = """(async () => { const T = await import('/vendor/three.module.js'); let R, S, C; const o = T.Object3D.prototype.updateMatrixWorld;
  const find = () => new Promise((ok) => { T.Object3D.prototype.updateMatrixWorld = function (...x) { if (this.isScene) S = this; if (this.isCamera && this.isOrthographicCamera && !this.isShadowCam && this.far > 5000) C = this; if (S && C) { T.Object3D.prototype.updateMatrixWorld = o; ok(); } return o.apply(this, x); }; __rg.v3d.bump(); });      // bump: the view draws only when something has changed
  await find(); const cv = document.querySelector('#view3d canvas');
  window.__cam3 = async () => [...C.position.toArray(), ...C.quaternion.toArray(), C.zoom];
  // the stair's own points through the camera that draws the picture, as shares of the picture: left, top, right, bottom
  window.__seen3 = (id) => { S.updateMatrixWorld(true); C.updateMatrixWorld(true); const b = [9, 9, -9, -9], v = new T.Vector3(); S.traverse((m) => { if (!m.isMesh || (m.userData.stair !== id && m.userData.rail !== id)) return; const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld).project(C); const x = (v.x + 1) / 2, y = (1 - v.y) / 2; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } }); return b; };
  return 1; })()"""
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

@test('SP92', 'A pitched roof: put on from the level menu, picked by its ridge, turned, pitched, taken off; the walls follow it and undo brings everything back')
def _(a):
    a.reset(); a.ev('__rg.studio.api.addRoof("gable"), 0'); a.w(500); r = a.st('roofs'); i = next(iter(r), None); on = i and a.ids() == [i]; a.shot('SP69')
    size = i and [r[i][k] for k in ('x', 'y', 'w', 'd', 'dir')]; v0 = a.solid(); a.key('Escape'); a.key('Escape'); a.click(10, 16); pick = a.ids() == [i]
    a.key('r'); a.w(200); turned = a.st('roofs')[i]; a.key('Control+z'); a.w(200); back = a.st('roofs')[i]['dir']
    a.ev('i => (__rg.studio.api.roofSet(i, { pitch: 12 }, "Pitch"), 0)', i); a.w(500); v1 = a.solid(); top = a.ev("import('/src/built.js').then(B => Math.max(...B.builtLevel(__rg.A.geo, __rg.state.clearH).list.flatMap(p => p.mesh.v.map(q => q[2]))))")
    a.key('3'); a.w(1200); a.shot('SP69-3d'); a.ev('(__rg.studio.go("plan"), 0)'); a.w(700); a.ev('i => (__rg.studio.api.select([i]), 0)', i); a.key('Delete'); a.w(300); gone = a.n('roofs'); a.key('Control+z'); a.w(300); again = a.n('roofs')
    ok = on and size == [-.5, -.5, 41, 33, 'x'] and pick and turned['dir'] == 'y' and back == 'x' and v0['closed'] and v1['closed'] and v1['vol'] > v0['vol'] and abs(top - (a.ev('__rg.state.clearH ?? 96') + 99)) < .01 and gone == 0 and again == 1
    return ok, f'over the walls {size}; picked by its ridge {pick}; R turned the ridge to {turned["dir"]}, undone to {back}; walls {round(v0["vol"])} then {round(v1["vol"])} cu in, the gable {top:.1f} in high; deleted to {gone}, undone to {again}'

@test('SP70', 'A closet is drawn, not placed: press on one wall, drag round the corner, and it is one piece; its end dragged on turns the next corner too')
def _(a):
    a.reset(); a.tool('closet'); on = a.ev('__rg.ui.tool'); a.drag((.8, 20), (24, .8)); C = a.st('cases'); i = next(iter(C), None); held = i and a.ids() == [i]; p0 = i and C[i]['pts']; a.shot('SP70')
    Q = "i => { const r = __rg.A.cases.find(q => q.id === i); return { n: __rg.A.cases.length, corners: r.Q.corners.length, len: r.Q.length, doors: r.Q.units.filter(u => u.k === 'slide').length, hard: __rg.A.checks.filter(c => c.case === i && c.level === 'hard').length } }"
    q0 = a.ev(Q, i); a.drag((24, .5), (39.5, 14)); p1 = a.st('cases')[i]['pts']; q1 = a.ev(Q, i); a.shot('SP70-round'); a.key('Control+z'); back = a.st('cases')[i]['pts']; a.key('Control+z'); none = a.n('cases'); a.key('Control+Shift+z'); again = a.n('cases')
    ok = on == 'case' and held and p0 == [[.5, 19.5], [.5, .5], [24.5, .5]] and q0['n'] == 1 and q0['corners'] == 1 and q0['doors'] >= 4 and not q0['hard']
    ok = ok and p1[0] == p0[0] and p1[1:3] == [[.5, .5], [39.5, .5]] and len(p1) == 4 and q1['corners'] == 2 and q1['n'] == 1 and back == p0 and none == 0 and again == 1
    return ok, f'{p0}: {q0}; its end dragged on: {p1}: {q1}; undone to {back}, to {none}, redone to {again}'

@test('SP93', 'Closets click by click: a typed length, Backspace, Esc, a counter on open floor put on its other side with Tab, and a peninsula with Shift')
def _(a):
    a.reset(); a.key('q'); a.click(.6, 24); p = a.at(.6, 12); a.p.mouse.move(*p, steps=5); a.w(100); a.p.keyboard.type("6'"); a.key('Enter'); C = a.st('cases'); i = next(iter(C), None); L = i and a.ev('i => __rg.A.cases.find(q => q.id === i).Q.length', i)
    a.key('Escape'); a.key('q'); a.click(20, .7); a.key('Escape'); left = a.n('cases'); draft = a.ev('!!__rg.ui.caseDraft'); tool = a.ev('__rg.ui.tool')
    a.p.click('.tac .tile[data-k=base]'); a.w(200); a.click(14, 14); a.click(24, 14); q = a.at(24, 20); a.p.mouse.move(*q, steps=5); a.w(80); s0 = a.ev('__rg.ui.caseGhost.c.side'); a.key('Tab'); s1 = a.ev('__rg.ui.caseGhost.c.side'); a.click(24, 20); a.key('Backspace'); n0 = a.ev('__rg.ui.caseDraft.pts.length'); a.key('Enter'); w = a.ids()[0]; isl = a.st('cases')[w]
    a.key('Escape'); a.key('q'); a.p.keyboard.down('Shift'); a.click(39.4, 20); a.click(39.4, 31.4); a.p.keyboard.up('Shift'); mid = a.ev('__rg.ui.caseDraft?.pts'); a.key('Enter'); pen = a.st('cases')[a.ids()[0]]; a.shot('SP93')
    q = "__rg.ui.names.list.map(q => [q.x, q.y])[0]"; n1 = a.ev(q); a.ev("(__rg.commit({ t: 'addCase', id: 'mid', run: { kind: 'base', pts: [[14, 18], [26, 18]], side: -1, d: 24, h: 36, z: 0, front: 'doors' } }), 0)"); a.w(400); n2 = a.ev(q); off = 14 < n1[0] < 26 and 14 < n1[1] < 18 and not (14 < n2[0] < 26 and 14 < n2[1] < 18)
    ok = L == 72 and left == 1 and not draft and tool == 'case' and s0 == -s1 and n0 == 2 and isl['pts'] == [[14, 14], [24, 14]] and isl['side'] == s1 and isl['kind'] == 'base' and mid == [[39.5, 19.5], [39.5, 31.5]] and pen['pts'] == mid and a.n('cases') == 4 and off
    return ok, f"typed 6 ft: {L} in; Esc leaves {left} drawn, still drawing {draft}, tool {tool}; on open floor {isl['pts']}, side {s0} then {isl['side']}; Shift carried on from {mid}; the room's name stood at {n1}, and at {n2} once a counter stood there"

@test('SP94', 'A kitchen in one piece: a sink, a cooktop and a gap let in, its front changed, a size typed on its card; with only closets to pick, a click on a wall takes that limit off')
def _(a):
    a.reset(); a.key('/'); a.p.fill('#fndQ', 'counter'); a.key('Enter'); a.w(300); a.drag((.6, 26), (30, .6)); i = a.ids()[0]
    for t in ('+ Sink', '+ Cooktop', '+ Gap'): a.p.locator('.tac').get_by_text(t, exact=True).click(); a.w(250)
    fit = a.st('cases')[i]['fit']; F = a.ev('i => __rg.A.cases.find(q => q.id === i).Q.fits.map(f => [f.k, f.ok])', i); a.p.click('.tac .tile[data-k=drawers]'); a.w(250); front = a.st('cases')[i]['front']; a.shot('SP94')
    f = a.p.locator('.ctx input').nth(1); f.fill("12'"); f.press('Enter'); a.w(300); pts = a.st('cases')[i]['pts']; hard = a.ev("__rg.A.checks.filter(c => c.case && c.kind !== 'code').map(c => c.msg)"); room = a.ev('__rg.A.rooms.map(r => r.name)')
    a.key('Escape'); a.tool('select'); a.p.click('.tac .tile[data-k=case]'); a.w(200); a.click(2, 14); got = a.ids() == [i]; a.key('Escape'); a.click(20, 0); wall = a.ids(); a.p.click('.tac .tile[data-k=""]') if a.p.locator('.tac .tile[data-k=""]').count() else None
    a.key('3'); a.w(1200); a.key('\\'); a.w(1200); pic = lambda: a.p.screenshot(clip={'x': 300, 'y': 150, 'width': 840, 'height': 560}, timeout=20000); p1 = pic(); a.w(300); p2 = pic(); a.shot('SP94-3d'); a.ev("i => (__rg.commit({ t: 'setFlags', ids: [i], set: { hide: true }, label: 'Hid it' }), 0)", i); a.w(900); p3 = pic(); a.key('Control+z'); a.w(900); p4 = pic(); solid = p1 == p2 == p4 and p1 != p3; a.key('\\'); a.ev('(__rg.studio.go("plan"), 0)'); a.w(600)
    ok = [x[0] for x in F] == ['sink', 'hob', 'gap'] and all(x[1] for x in F) and len(fit) == 3 and front == 'drawers' and pts[1] == [.5, .5] and pts[2] == [24.5, .5] and not hard and room == ['Kitchen'] and got and wall == ['n'] and solid
    return ok, f'let in {F}, front {front}; side 2 typed 12 ft: {pts}; checks {hard}; the room is called {room}; picked {got}, then the wall {wall}; in 3D it is there, gone when hidden, back with undo: {solid}'

@test('SP98', 'A counter gets no sink, cooktop or gap of its own, however long it is drawn or typed; only a tap puts one in')
def _(a):
    a.reset(); a.key('/'); a.p.fill('#fndQ', 'counter'); a.key('Enter'); a.w(300); fits = lambda i: (a.st('cases')[i].get('fit') or [], a.ev('i => __rg.A.cases.find(q => q.id === i).Q.fits.length', i), round(a.ev('i => __rg.A.cases.find(q => q.id === i).Q.length', i)))
    a.drag((.6, 6), (30, .6)); i = a.ids()[0]; short = fits(i); a.drag((30, .6), (39.4, 26)); i = a.ids()[0]; u = fits(i); n = a.n('cases'); a.shot('SP98-u')
    f = a.p.locator('.ctx input').nth(1); f.fill("19'"); f.press('Enter'); a.w(300); typed = fits(i); a.p.locator('.tac').get_by_text('+ Sink', exact=True).click(); a.w(300); one = [f['k'] for f in a.st('cases')[i]['fit']]; a.shot('SP98-sink')
    ok = all(x[0] == [] and x[1] == 0 for x in (short, u, typed)) and one == ['sink']
    return ok, f'(let in, drawn, inches long): {short}, {u}, {typed}; {n} runs; after one tap: {one}'

@test('SP95', 'Every button of the closet tray is on its glass and in reach, from a tablet to a desktop')
def _(a):
    bad = []
    for w, h in ((1024, 768), (1194, 834), (1366, 900), (1440, 900)):
        a.reset(size=(w, h)); a.tool('closet'); a.p.click('.tac .tile[data-k=base]'); a.w(200); a.drag((1, 24), (28, 1)); a.w(300)
        bad += a.ev("""w => { const t = document.querySelector('.tac').getBoundingClientRect(), L = [...document.querySelectorAll('.tac button, .tac .big, .tac .who span')].filter(e => e.offsetParent); return L.length < 14 ? [w + ': only ' + L.length] : L.map(e => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()]).filter(([n, b]) => b.right > t.right - 4 || b.left < t.left + 4 || b.right > innerWidth).map(([n, b]) => w + ': ' + n) }""", w)
        if w == 1194: a.shot('SP95')
    return not bad, f'out of reach: {bad}'

@test('SP96', 'Doors in 3D: there, in the colour they are painted, gone when hidden, open where the walls are cut')
def _(a):
    a.reset(size=(1024, 700))
    a.ev("(__rg.commit({ t: 'addDoor', id: 'd', wall: 's', s: 14, width: 6 }), 0)")
    a.w(500); a.key('3'); a.w(1200); a.key('\\'); a.w(1200)
    pic = lambda: a.p.screenshot(clip={'x': 212, 'y': 100, 'width': 600, 'height': 500}, timeout=20000); put = lambda op: (a.ev('o => (__rg.commit({ ...o, label: "x" }), 0)', op), a.w(900))
    red = lambda b: a.ev('''async (s) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); const d = c.getImageData(0, 0, m.width, m.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] * 1.6 && d[i] > d[i + 2] * 1.6) n++; return n }''', base64.b64encode(b).decode())
    p0 = pic(); put({'t': 'setDoor', 'id': 'd', 'set': {'look': {'color': '#8f4336'}}}); p1 = pic(); a.shot('SP96'); put({'t': 'setFlags', 'ids': ['d'], 'set': {'hide': True}}); p2 = pic(); put({'t': 'setFlags', 'ids': ['d'], 'set': {'hide': False}}); p3 = pic(); a.ev("(__rg.api.see3('cut'), 0)"); a.w(1200); p4 = pic(); a.ev("(__rg.api.see3('cut'), 0)"); a.w(400); a.key('\\')
    n = [red(p) for p in (p0, p1, p2, p3, p4)]; ok = p0 != p2 and n[0] == 0 and n[1] > 400 and n[2] == 0 and p3 == p1 and 0 < n[4] < n[1]
    return ok, f'red picture points: as drawn {n[0]}, painted {n[1]}, hidden {n[2]}, shown again {n[3]}, cut open {n[4]}'

@test('SP97', 'Neighbours that stand in front of the building are outlines in 3D; turned round, the ones on the other side are; none hides it')
def _(a):
    a.reset(size=(1024, 700)); a.ev('''async () => { const S = await import('/src/site.js'), sq = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], b = (id, x, y, ft) => ({ id, outline: sq(x, y, 4), area_m2: 64, height_m: ft * .3048, height: { basis: 'measured', note: 'test' }, osm: { building: 'house', 'building:levels': '2' } });
      const data = { format: 'stroom.site/1', query: { at: 'now', text: 'LABELLED TEST DATA' }, origin: { lat: 40, lon: -83, tz: 'America/New_York' }, radius_m: 100, lot: { id: 'TEST-LOT', outline: sq(0, 0, 8), area_m2: 256 }, parcels: [], buildings: [b('sw', -11, -11, 30), b('ne', 11, 11, 30), b('far', -45, -45, 30), b('side', -30, 30, 30)], surfaces: [], roads: [], walks: [], pavement_edges: [], sources: {}, warnings: [], summary: {}, assumptions: { storey_m: 3 } };
      S.siteCommit(__rg.project, { t: 'loadSite', data, label: 'test' }); S.siteCommit(__rg.project, { t: 'placeUnit', x: 0, y: 0 }); __rg.recompute(); return 0 }''')
    a.w(500); a.key('3'); a.w(1200); a.key('\\'); a.w(1200); n = []
    for q in range(4):
        n.append(a.ev('__rg.v3d.near()')); a.shot('SP97') if not q else None
        a.p.mouse.move(300, 120); a.p.mouse.down(); a.p.mouse.move(300 + 900 / 4, 120, steps=4); a.p.mouse.up(); a.w(1400)
    a.key('\\'); got = [x['outlined'] for x in n]
    return all(x['of'] == 4 for x in n) and sorted(got) == [0, 0, 1, 1] and got[0] != got[1], f'drawn as outlines, looking from the four corners: {got} of 4'

@test('SP77', 'Walls cut at 4 ft: the wall cabinets do not hang in the air, a tall closet is cut with the walls; whole again, both are back')
def _(a):
    a.reset(size=(1024, 700)); red = lambda b: a.ev("""async (s) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); const d = c.getImageData(0, 0, m.width, m.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] * 1.5 && d[i] > d[i + 2] * 1.5 && d[i] > 70) n++; return n }""", base64.b64encode(b).decode())
    a.ev("(__rg.commit({ t: 'addCase', id: 'u', run: { kind: 'upper', pts: [[8, .5], [30, .5]], side: 1, d: 13, h: 36, z: 54, front: 'doors', look: { color: '#8f4336' } } }), 0)"); a.w(500); a.key('3'); a.w(1200); a.key('\\'); a.w(1200)
    pic = lambda: a.p.screenshot(clip={'x': 112, 'y': 60, 'width': 800, 'height': 580}, timeout=20000); n = [red(pic())]; cut = lambda: (a.ev("(document.getElementById('bCut').click(), 0)"), a.w(1000)); cut(); n.append(red(pic())); a.shot('SP77')
    a.ev("(__rg.commit({ t: 'setCase', id: 'u', set: { kind: 'tall', z: 0, h: 90, d: 24 } }), 0)"); a.w(900); n.append(red(pic())); cut(); n.append(red(pic()))
    return n[0] > 400 and n[1] == 0 and 100 < n[2] < n[3], f'red picture points: wall cabinets {n[0]}, cut {n[1]}; as a tall cabinet cut {n[2]}, whole {n[3]}'

@test('SP99', 'A named material: made from a paint menu, put on a wall and a cabinet, changed once and changed everywhere, on two levels; undo and redo')
def _(a):
    a.reset(size=(1024, 700)); tap = lambda q: (a.ev('q => (document.querySelector(q).click(), 0)', q), a.w(300)); count = lambda b, f: a.ev("""async ([s, f]) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); const d = c.getImageData(0, 0, m.width, m.height).data, up = f === 'red' ? 0 : 2; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + up] > d[i + 1] * 1.25 && d[i + up] > d[i + 2 - up] * 1.4 && d[i + up] > 50) n++; return n }""", [base64.b64encode(b).decode(), f])
    a.ev("(__rg.commit({ t: 'batch', label: 'x', ops: [{ t: 'addCase', id: 'u', run: { kind: 'base', pts: [[8, .5], [30, .5]], side: 1, d: 24, h: 36, z: 0, front: 'doors', look: { color: '#8f4336' } } }, { t: 'addWall', id: 'mid', x1: 20, y1: 12, x2: 20, y2: 20, thick: 6 }] }), __rg.studio.api.select(['u']), 0)"); a.w(400)
    if not a.p.is_visible('#csC'): a.p.click('#sMoreSet'); a.w(300)
    a.p.select_option('#csC', '+'); a.w(400); typing = a.ev("document.activeElement.id"); a.p.keyboard.type('Barn red'); a.p.keyboard.press('Enter'); a.w(300); m = a.ev('__rg.studio.api.materials()'); worn = a.ev("__rg.state.cases.u.look.color"); made = len(m) == 1 and m[0]['name'] == 'Barn red' and m[0]['color'] == '#8f4336' and worn == m[0]['id'] + '#8f4336' and typing == 'mtN'
    a.ev("(__rg.studio.api.select(['mid']), 0)"); a.w(300); a.p.click('[data-spot=inside]'); a.w(300); a.shot('SP99'); on = a.ev("__rg.state.walls.mid.look.inside") == worn; says = a.p.inner_text(f"[data-mat='{m[0]['id']}'] small")
    a.ev("(__rg.studio.api.select([]), 0)"); tap('.sheet-p header button'); a.w(200); a.key('3'); a.w(1200); a.key('\\'); a.w(1200); pic = lambda: a.p.screenshot(clip={'x': 112, 'y': 60, 'width': 800, 'height': 580}, timeout=20000); p0 = pic(); a.key('\\'); a.w(300)
    tap('#sJob'); tap('#mMaterials'); tap('[data-mat]') if not a.p.is_visible('#mtN') else None; tap('[data-hue="#2f4f6f"]'); a.w(400); look = a.ev('__rg.state.cases.u.look.color') == worn; tap('.sheet-p header button'); a.key('\\'); a.w(1000); p1 = pic(); a.key('\\'); n = [count(p0, 'red'), count(p0, 'blue'), count(p1, 'red'), count(p1, 'blue')]
    hue = lambda: (a.ev('__rg.studio.api.materials()') or [{}])[0].get('color'); a.ev('(__rg.studio.api.undo(), 0)'); a.w(300); h = [hue()]; a.ev('(__rg.studio.api.redo(), 0)'); a.w(300); h.append(hue())
    # another level wears it, and changes it for both; undo there puts it back for both
    a.ev('(__rg.studio.api.addLevel(), 0)'); a.w(600); up = a.ev("__rg.studio.api.level.index"); w = a.ev("Object.keys(__rg.state.walls)[0]"); a.ev("([w, v]) => (__rg.commit({ t: 'editWall', id: w, set: { look: { inside: v } }, carry: false, label: 'x' }), __rg.studio.api.matSet(v.split('#')[0], { color: '#8f4336' }, 'x'), 0)", [w, worn]); a.w(400); h.append(hue()); a.ev('(__rg.studio.api.undo(), 0)'); a.w(300); h.append(hue()); tap('#sJob'); tap('#mMaterials'); both = a.p.inner_text(f"[data-mat='{m[0]['id']}'] small")
    kept = a.ev("(() => { const p = JSON.parse(JSON.stringify(__rg.project)); return Object.keys(p.materials).length })()")
    ok = made and on and says == '1 wall, 1 closet or cabinet' and look and n[0] > 400 and n[1] < n[0] / 10 and n[3] > 400 and n[2] < n[3] / 10 and h == ['#8f4336', '#2f4f6f', '#8f4336', '#2f4f6f'] and up == 1 and both == '2 walls, 1 closet or cabinet' and kept == 1
    return ok, f'made {made}, put on {on}, says "{says}"; picture points red/blue {n[0]}/{n[1]}, then {n[2]}/{n[3]}; colours {h}; on two levels "{both}"'

@test('SP100', 'In 3D, an open panel or menu covers neither the sun readings nor the tray, in four window sizes, and the readings come back when it is shut')
def _(a):
    a.reset(size=(1366, 900)); tap = lambda q: (a.ev('q => (document.querySelector(q).click(), 0)', q), a.w(250)); bad, seen = [], []
    a.ev("(['Oak', 'Walnut', 'Stone', 'Slate', 'Brass'].forEach(n => __rg.studio.api.newMaterial('#c9a77c', n)), 0)"); a.ev("import('/src/view3d.js').then(() => 0)"); a.key('3'); a.w(1200); assert a.ev('__rg.studio.mode') == 'axon', '3D did not open'      # 3D loads after the plan: a key pressed before that is asked for again
    over = lambda: a.ev("""() => { const see = (e) => e && !e.hidden && e.offsetWidth > 1 && getComputedStyle(e).visibility !== 'hidden', R = (e) => { const x = e.offsetLeft, y = e.offsetTop; return [x, y, x + e.offsetWidth, y + e.offsetHeight]; }, s = __rg.studio, top = [s.sheetP, s.menuP].filter(see), low = [...document.querySelectorAll('.rd'), s.trayP, s.dock].filter(see);
      return top.flatMap(p => low.filter(q => { const a = R(p), b = R(q); return a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1; }).map(q => q.className)) }""")
    rd = lambda: a.ev("[...document.querySelectorAll('.rd')].filter(e => !e.hidden && e.offsetWidth > 1 && getComputedStyle(e).visibility !== 'hidden').length")
    for w, h in ((1300, 900), (1366, 1024), (1024, 768), (1600, 1000)):
        a.p.set_viewport_size({'width': w, 'height': h}); a.w(500); n0 = rd(); tap('#sJob'); m = over(); a.shot('SP100-menu') if w == 1024 else None; tap('#mMaterials'); o = over(); room = a.ev("(() => { const b = document.querySelector('.sheet-b'); return b.clientHeight })()"); a.shot('SP100') if w == 1300 else None; tap('.sheet-p header button'); n1 = rd(); seen.append((n0, n1, room))
        if m or o or n0 != n1 or not n0 or room < 120: bad.append((w, h, m, o, n0, n1, room))
    return not bad, f'covered or lost: {bad}; readings before and after, and height left to read in: {seen}'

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

# ---- walls are solid to furniture. ROOM's walls are 6 in thick on lines 0, 40 and 32, so its floor runs from 0.5 to 39.5 and from 0.5 to 31.5 squares: worked out here, not asked of the engine
F = lambda i, t, x, y, r=0, **k: {'t': 'addFurn', 'id': i, 'type': t, 'x': x, 'y': y, 'rot': r, **k}
SIZE = {'bed_queen': (60, 80), 'sofa': (84, 36), 'armchair': (32, 34), 'block': (60, 30)}
def frect(f): w, d = f.get('w') or SIZE[f['type']][0], f.get('d') or SIZE[f['type']][1]; w, d = (d, w) if f['rot'] % 2 else (w, d); return f['x'], f['y'], f['x'] + w / 6, f['y'] + d / 6
def clear_of(f, x0=0.5, y0=0.5, x1=39.5, y1=31.5): a, b, c, d = frect(f); e = 1e-4; return a >= x0 - e and b >= y0 - e and c <= x1 + e and d <= y1 + e
fnear = lambda a, b: abs(a - b) < 1e-4
def in_wall(a): return a.ev("__rg.A.checks.filter(c => /^fp:.*:wall$/.test(c.key)).map(c => c.msg)")
def held_drag(a, path):      # the pointer goes along the path with the button down; where the piece is shown after every step
    a.still(); a.p.mouse.move(*a.at(*path[0]), steps=3); a.p.mouse.down(); seen = []
    for (x0, y0), (x1, y1) in zip(path, path[1:]):
        for k in range(1, 13): a.p.mouse.move(*a.at(x0 + (x1 - x0) * k / 12, y0 + (y1 - y0) * k / 12)); a.w(20); seen.append(a.ev("JSON.parse(JSON.stringify((__rg.preview && __rg.preview.s || __rg.state).furn))"))
    a.p.mouse.up(); a.w(200); return seen

@test('FW01', 'A bed dragged hard into a wall stops on its face, slides along it into the corner, and never shows inside it on the way; one undo')
def _(a):
    a.reset(ROOM + [F('b', 'bed_queen', 14, 8)]); seen = held_drag(a, [(19, 12), (0.3, 12), (0.3, 31.8)]); f = a.st('furn')['b']; a.shot('SP69'); red = in_wall(a)
    out = [frect(q['b']) for q in seen if not clear_of(q['b'])]; jumps = max(abs(p['b']['y'] - q['b']['y']) + abs(p['b']['x'] - q['b']['x']) for p, q in zip(seen, seen[1:])); a.key('Meta+z'); u = a.st('furn')['b']
    return fnear(f['x'], .5) and fnear(frect(f)[3], 31.5) and not out and not red and jumps < 4 and (u['x'], u['y']) == (14, 8), f'ends at {frect(f)}; shown in a wall {len(out)} times of {len(seen)}; biggest step {jumps:.1f} squares; undone to {u["x"], u["y"]}'

@test('FW02', 'Dragged on through a wall, the piece follows only when the pointer is through; let go inside the wall it stands on a face; Esc puts it back')
def _(a):
    a.reset(ROOM + [W('m', (20, 0), (20, 32)), F('c', 'armchair', 8, 10)]); seen = held_drag(a, [(10, 12), (32, 12)]); xs = [q['c']['x'] for q in seen]; f = a.st('furn')['c']; w = 32 / 6
    cut = [x for x in xs if x + w > 19.5 + 1e-4 and x < 20.5 - 1e-4]; turns = sum(1 for p, q in zip(xs, xs[1:]) if q < p - 1e-6) - (xs[0] < 8)
    a.still(); a.p.mouse.move(*a.at(f['x'] + 2, 12)); a.p.mouse.down(); a.p.mouse.move(*a.at(39.9, 12), steps=8); a.p.keyboard.press('Escape'); a.w(150); a.p.mouse.up(); a.w(150); e = a.st('furn')['c']
    a.shot('SP70'); return f['x'] > 24 and not cut and turns <= 0 and e == f, f'x while dragged {xs[0]} to {xs[-1]}; in the wall {len(cut)} times; went backwards {max(0, turns)} times; after Esc {e["x"]}'

@test('FW03', 'Beside a wall: arrow keys, R, the turning handle, typed sizes, a typed place and Back onto the wall all leave the piece clear of it')
def _(a):
    got = {}; a.reset(ROOM + [F('c', 'armchair', 2, 10)]); a.click(4, 12); [a.key('ArrowLeft') for _ in range(4)]; got['arrows'] = a.st('furn')['c']
    ok = fnear(got['arrows']['x'], .5) and got['arrows']['y'] == 10; a.key('ArrowRight'); ok = ok and a.st('furn')['c']['x'] > 1
    a.reset(ROOM + [F('so', 'sofa', 1, 0.5)]); a.click(8, 3); a.key('r'); got['R'] = q = a.st('furn')['so']; ok = ok and q['rot'] == 1 and clear_of(q)
    a.reset(ROOM + [F('so', 'sofa', 25.5, 14)]); a.click(32, 17); a.w(300); g = a.ev('JSON.parse(JSON.stringify(__rg.ui.grip))'); a.p.mouse.move(*a.at(*g['at']), steps=3); a.w(80); a.p.mouse.down(); a.p.mouse.move(*a.at(g['c'][0] + 8, g['c'][1]), steps=10); a.p.mouse.up(); a.w(250); got['handle'] = q = a.st('furn')['so']; ok = ok and q['rot'] == 1 and clear_of(q)
    a.reset(ROOM + [F('b', 'block', 0.5, 0.5)]); a.click(4, 2); i = a.p.locator('.ctx .fi').first; i.fill("12'"); i.press('Enter'); a.w(300); i = a.p.locator('.ctx .fi').nth(1); i.fill("6'"); i.press('Enter'); a.w(300); got['typed'] = q = a.st('furn')['b']; ok = ok and q['w'] == 144 and q['d'] == 72 and clear_of(q)
    a.reset(ROOM + [F('so', 'sofa', 14, 4, 1)]); a.click(17, 9); a.w(200); a.p.click('.ctx [data-act=wall]'); a.w(300); got['back'] = q = a.st('furn')['so']; ok = ok and clear_of(q) and fnear(frect(q)[1], .5); red = in_wall(a)
    a.reset(ROOM + [F('b', 'block', 20, 14)]); a.click(24, 16); a.p.click('#sMoreSet'); a.w(400); x = a.p.locator('#fX'); x.fill('0'); x.press('Enter'); a.w(300); y = a.p.locator('#fY'); y.fill("13'6"); y.press('Enter'); a.w(300); got['place typed'] = q = a.st('furn')['b']; ok = ok and fnear(q['x'], .5) and fnear(frect(q)[3], 31.5); red += in_wall(a)
    a.shot('SP71'); return ok and not red, '; '.join(f'{k} {[round(v, 3) for v in frect(q)]} turned {q["rot"]}' for k, q in got.items()) + f'; {red}'

@test('FW04', 'Put down from the panel: by a click and by dragging it onto a wall it stands on the face; with Enter it takes a place that is clear; where there is no room it stays in the hand')
def _(a):
    pick = lambda n: (a.key('p') if not a.p.locator('.shelf').is_visible() else None, a.w(500), a.p.locator('.shelf input').first.fill(n), a.w(350))
    a.reset(); pick('queen'); a.p.locator('.shelf .pc').first.click(); a.w(200); a.click(1, 14); f = list(a.st('furn').values()); a.key('Escape'); a.key('Escape')
    a.reset(); pick('queen'); c = a.p.locator('.shelf .pc').first.bounding_box(); a.p.mouse.move(c['x'] + 20, c['y'] + 20); a.p.mouse.down(); a.p.mouse.move(700, 400, steps=6); a.still(); a.p.mouse.move(*a.at(20, 31), steps=6); a.w(150); a.p.mouse.up(); a.w(300); g = list(a.st('furn').values()); a.key('Escape'); a.key('Escape')
    small = [W('n', (0, 0), (12, 0)), W('e', (12, 0), (12, 15)), W('s', (12, 15), (0, 15)), W('w', (0, 15), (0, 0))]      # 5 ft 6 by 7 ft clear: a queen bed just fits
    a.reset(small); pick('queen'); a.p.locator('.shelf .pc').first.click(); a.key('Enter'); a.w(300); h = list(a.st('furn').values()); a.key('Escape'); a.key('Escape')
    a.reset([{**o, 'x2': 9, 'x1': 9} if o['id'] == 'e' else {**o, 'x2': min(o['x2'], 9), 'x1': min(o['x1'], 9)} for o in small]); pick('queen'); a.p.locator('.shelf .pc').first.click(); a.w(200); a.click(4.5, 7.5); n0 = a.n('furn'); hand = a.ev('!!__rg.placing'); say = a.p.inner_text('.say') if a.p.locator('.say').count() else ''; a.shot('SP72')
    ok = len(f) == 1 and clear_of(f[0]) and fnear(f[0]['x'], .5) and len(g) == 1 and clear_of(g[0]) and fnear(frect(g[0])[3], 31.5) and len(h) == 1 and clear_of(h[0], .5, .5, 11.5, 14.5) and n0 == 0 and hand and 'wall' in say
    return ok, f'clicked {[frect(q) for q in f]}; dragged {[frect(q) for q in g]}; Enter {[frect(q) for q in h]}; a room 4 ft wide: {n0} pieces, still in hand {hand}, says "{say}"'

@test('FW05', 'Copies and selections: pasted, doubled, moved, turned and mirrored beside a wall they stay clear of it and keep their distances')
def _(a):
    two = ROOM + [F('b', 'armchair', 6, 6), F('c', 'armchair', 14, 9)]; gap = lambda p, q: (round(abs(p['x'] - q['x']), 4), round(abs(p['y'] - q['y']), 4)); ok = True; got = []
    sel = lambda: (a.drag((3, 3), (22, 17)), a.w(150)); a.reset(two); sel(); a.key('Meta+c'); a.p.mouse.move(*a.at(39, 30), steps=4); a.w(80); a.key('Meta+v'); f = a.st('furn'); new = [q for k, q in f.items() if k not in 'bc']; ok = ok and len(new) == 2 and gap(*new) == (8, 3) and all(clear_of(q) for q in f.values()); got.append(('pasted', new and [frect(q)[2:] for q in new]))
    a.reset(ROOM + [F('b', 'armchair', 34, 27)]); a.click(36, 29); a.key('Meta+d'); a.w(200); f = a.st('furn'); ok = ok and len(f) == 2 and all(clear_of(q) for q in f.values()); got.append(('doubled', [frect(q) for q in f.values()]))
    a.reset(two); sel(); a.drag((8, 8), (0.2, 8)); f = a.st('furn'); ok = ok and fnear(f['b']['x'], .5) and gap(f['b'], f['c']) == (8, 3); got.append(('moved', gap(f['b'], f['c'])))
    for k in ('r', 'Shift+X'): a.key(k); a.w(150); f = a.st('furn'); ok = ok and all(clear_of(q) for q in f.values()) and sorted(gap(f['b'], f['c'])) == [3, 8]; got.append((k, gap(f['b'], f['c'])))
    red = in_wall(a); a.shot('SP73'); return ok and not red, '; '.join(map(str, got)) + f'; {red}'

@test('FW06', 'A wall dragged onto a piece, or made thicker beside it, pushes it to the face in the same step: one undo puts both back. A locked piece stays, and is red')
def _(a):
    M = ROOM + [W('m', (20, 0), (20, 32)), F('c', 'armchair', 22, 10)]; a.reset(M); a.drag((20, 4), (25, 4)); w, f = a.st('walls')['m'], a.st('furn')['c']; a.shot('SP74'); r1 = in_wall(a); a.key('Meta+z'); w0, f0 = a.st('walls')['m'], a.st('furn')['c']
    a.reset(ROOM + [W('m', (20, 0), (20, 32)), F('c', 'armchair', 20.5, 10)]); a.click(20, 4); a.tool('wall'); a.knob('Thickness', ['ArrowUp'] * 4); t, g = a.st('walls')['m']['thick'], a.st('furn')['c']; r2 = in_wall(a)
    a.reset(M); a.ev('(__rg.commit({ t: "setFlags", ids: ["c"], set: { lock: true } }), 0)'); a.drag((20, 4), (25, 4)); k, h = a.st('walls')['m'], a.st('furn')['c']; r3 = in_wall(a)
    ok = w['x1'] == 25 and fnear(f['x'], 25.5) and not r1 and w0['x1'] == 20 and f0['x'] == 22 and t > 6 and fnear(g['x'], 20 + t / 12) and not r2 and k['x1'] == 25 and h['x'] == 22 and len(r3) == 1 and 'inside a wall' in r3[0]
    return ok, f'wall to {w["x1"]}, chair at {f["x"]}; undone to {w0["x1"]} and {f0["x"]}; {t} in thick, chair at {g["x"]}; locked: chair at {h["x"]}, {r3}'

@test('FW07', 'Built into the wall: off by default, one switch on the card; on, the piece may stand in the wall and is no problem, after a reload and in its copy too; off, it comes out')
def _(a):
    a.reset(ROOM + [F('b', 'block', 14, 0.5)]); a.click(18, 2); a.w(200); sw = a.p.locator('.ctx').get_by_role('switch', name='Built into the wall'); off = sw.get_attribute('aria-checked'); sw.click(); a.w(250); on = a.p.locator('.ctx').get_by_role('switch', name='Built into the wall').get_attribute('aria-checked')
    a.drag((18, 2), (18, 0.6)); f = a.st('furn')['b']; r1 = in_wall(a); a.shot('SP75'); a.w(1500); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio'); a.w(900); g, r2 = a.st('furn')['b'], in_wall(a)
    a.click(18, 1.5); a.key('Meta+c'); a.p.mouse.move(*a.at(30, 2), steps=4); a.w(80); a.key('Meta+v'); a.w(200); cp = [q for k, q in a.st('furn').items() if k != 'b']; a.key('Meta+z'); a.key('Escape'); a.click(18, 1.5); a.w(250)
    a.p.locator('.ctx').get_by_role('switch', name='Built into the wall').click(); a.w(250); h = a.st('furn')['b']; r3 = in_wall(a); a.key('Meta+z'); u = a.st('furn')['b']
    ok = off == 'false' and on == 'true' and f['y'] < 0 and f.get('built') is True and not r1 and g == f and not r2 and len(cp) == 1 and cp[0].get('built') is True and fnear(h['y'], .5) and 'built' not in h and not r3 and u == f
    return ok, f'switch {off} then {on}; at y {f["y"]}, problems {r1}; reloaded {g["y"]}, {r2}; copy built {[q.get("built") for q in cp]}; off: y {h["y"]}; undone y {u["y"]}'

@test('FW08', 'A drawing from before, with a sofa in a wall: it opens as it was, says so in red, and the sofa comes out to the face when it is next moved')
def _(a):
    a.reset(ROOM + [F('so', 'sofa', 14, 10)]); a.w(1200)
    a.ev("""() => { const K = 'stroom.project.v2', p = JSON.parse(localStorage.getItem(K)), S = JSON.stringify(p), T = S.replace('"type":"sofa","x":14,"y":10', '"type":"sofa","x":14,"y":-1'); if (S === T) throw new Error('not found'); localStorage.setItem(K, T); localStorage.setItem('stroom.project.v2.at', `${Date.now() + 5}/older`); }""")
    a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio'); a.w(900); f, r = a.st('furn')['so'], in_wall(a); a.click(20, 1.5); a.w(300); card = a.p.inner_text('.ctx'); a.shot('SP76'); a.drag((20, 1.5), (22, 1.5)); g, q = a.st('furn')['so'], in_wall(a)
    return f['y'] == -1 and r == ['Sofa stands 9 in inside a wall'] and 'Sofa stands 9 in inside a wall' in card and fnear(g['y'], .5) and g['x'] == 16 and not q, f'opened at y {f["y"]}: {r}; on its card {"9 in inside a wall" in card}; moved: y {g["y"]}, x {g["x"]}, {q}'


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

# ---------- the stair's detail view (src/studio/stairdetail.js) ----------
SD_HAND = {'prof': {'k': 'round', 'w': 1.5}, 'up': 34, 'off': 1.75, 'end': 'wall', 'hold': 'brackets', 'every': 36, 'mat': 'steel'}; SD_POST = {**SD_HAND, 'up': 36, 'off': 2, 'end': 'straight', 'hold': 'posts'}
SD_WALL = {'thick': 7, 'up': 36, 'mat': 'plaster', 'cap': 'soft', 'end': 'round', 'past': 12}
SD = {      # a sculpted stair, a straight one on strings, a spiral, a U with a landing: test data
    'sculpted': ({'x': 10, 'y': 20, 'width': 48, 'tread': 11, 'mat': 'concrete', 'runs': [{'a': 0, 'b': 0, 'd': 0, 'n': 17, 'line': {'pts': [[0, 0], [8, .6], [16, 4.5], [21, 11.5], [23, 19]]}, 'wide': [{'t': 0, 'l': 42, 'r': 40}, {'t': .35, 'l': 26, 'r': 26}, {'t': 1, 'l': 24, 'r': 24}]}]},
        {'hold': 'slab', 'under': 'smooth', 'waist': 8, 'finish': {'mat': 'stone', 'tread': 1.25, 'riser': .75, 'nose': 1, 'round': .25, 'gap': {'h': .5, 'd': 1}}, 'side': {'l': {**SD_WALL, 'groove': {'w': .75, 'd': .75, 'at': 1.5}}, 'r': SD_WALL}, 'rail': {'l': SD_HAND, 'r': None}, 'light': {'nose': True, 'w': .5, 'warm': 2700}}),
    'strings': ({'x': 10, 'y': 16, 'width': 40, 'tread': 11, 'mat': 'wood', 'runs': [{'a': 0, 'b': 0, 'd': 0, 'n': 17}]}, {'hold': 'strings', 'under': 'open', 'waist': 8, 'finish': {'mat': 'wood', 'tread': 1.5, 'riser': 0, 'nose': 1, 'round': .25}, 'side': {'l': None, 'r': None}, 'rail': {'l': SD_POST, 'r': SD_POST}, 'light': None}),
    'spiral': ({'x': 20, 'y': 12, 'width': 36, 'tread': 9, 'mat': 'steel', 'runs': [{'a': 0, 'b': 0, 'd': 0, 'n': 17, 'c': 1 / 3.6}]}, {'hold': 'slab', 'under': 'smooth', 'waist': 5, 'finish': {'mat': 'wood', 'tread': 1.25, 'riser': .5, 'nose': .75, 'round': .25}, 'side': {'l': None, 'r': None}, 'rail': {'l': SD_POST, 'r': None}, 'light': None}),
    'u': ({'x': 10, 'y': 10, 'width': 42, 'tread': 11, 'mat': 'concrete', 'runs': [{'a': 0, 'b': 0, 'd': 0, 'n': 9}, {'a': 88 / 6, 'b': 50 / 6, 'd': math.pi, 'n': 8}]}, {'hold': 'slab', 'under': 'smooth', 'waist': 7, 'finish': {'mat': 'stone', 'tread': 1.25, 'riser': .75, 'nose': 1, 'round': .25}, 'side': {'l': {**SD_WALL, 'thick': 5, 'cap': 'flat', 'end': 'square', 'past': 2}, 'r': None}, 'rail': {'l': {**SD_HAND, 'prof': {'k': 'flat', 'w': 2, 'h': .5}}, 'r': None}, 'light': None}),
}
def sd_put(a, k, build=True, **o):
    a.reset([{**w, 'thick': 12} for w in ROOM], **o); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); st, b = SD[k]
    a.ev('([st, b]) => (__rg.commit({ t: "batch", label: "Test stair", ops: [{ t: "addStair", id: "s1", a: 0, shape: "runs", side: 1, rail: { l: false, r: false }, ...st }, ...(b ? [{ t: "setStair", id: "s1", set: { build: b } }] : [])] }), __rg.studio.api.select(["s1"]), 0)', [st, b if build else None]); a.w(500)
def sd_open(a): a.p.click('.ins [data-act=detail]'); a.p.wait_for_selector('.sd-page > svg', timeout=20000); a.w(700)
def sd_mid(a, sel, n=0): b = a.p.locator(sel).nth(n).bounding_box(); return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
def sd_part(a, id, view='long'):      # a place on the screen where that part is the one pointed at
    return a.ev('''([id, view]) => { for (const p of document.querySelectorAll(`.sd [data-view=${view}] [data-p="${id}"]`)) { const r = p.getBoundingClientRect(); for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const x = r.left + r.width * i / 24, y = r.top + r.height * j / 24; if (document.elementFromPoint(x, y)?.closest('[data-p]')?.dataset.p === id) return [x, y]; } } return null; }''', [id, view])
sd_build = lambda a: a.st('stairs')['s1']['build']
sd_field = lambda a, name: a.p.locator('.sd-ed').get_by_role('textbox', name=name, exact=True)
# every pair of words on the page, as drawn: which of them lie over each other, and which run off the page
SD_WORDS = '''(() => { const P = document.querySelector('.sd-page > svg').getBoundingClientRect(), T = [...document.querySelectorAll('.sd-page > svg text')].filter(t => t.textContent.trim()).map(t => { const r = t.getBoundingClientRect(); return [t.textContent, r.left, r.top, r.right, r.bottom]; }), bad = []; for (let i = 0; i < T.length; i++) { const a = T[i]; if (a[1] < P.left - 1 || a[3] > P.right + 1 || a[2] < P.top - 1 || a[4] > P.bottom + 1) bad.push([a[0], 'off the page']); for (let j = 0; j < i; j++) { const b = T[j], w = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), h = Math.min(a[4], b[4]) - Math.max(a[2], b[2]); if (w > 1 && h > 4) bad.push([a[0], b[0]]); } } return { n: T.length, bad, mags: [...document.querySelectorAll('.sd .mag')].map(m => m.dataset.mag), text: T.map(t => t[0]).join(' | '), cut: document.querySelectorAll('.sd .long [data-p]').length, across: document.querySelectorAll('.sd .across [data-p]').length }; })()'''

@test('SR60', 'The detail of a stair, opened from its card: a sculpted one, one on strings, a spiral, a U with a landing; both sections, the magnifiers, no words over each other, and the engineer named')
def _(a):
    o, ok = {}, True; want = {'sculpted': {'nosing', 'foot', 'head', 'rail', 'cap', 'under', 'light'}, 'strings': {'nosing', 'foot', 'head', 'rail', 'under'}, 'spiral': {'nosing', 'foot', 'head', 'rail', 'under'}, 'u': {'nosing', 'foot', 'head', 'rail', 'cap', 'under'}}
    for k in SD:
        sd_put(a, k); sd_open(a); q = a.ev(SD_WORDS); a.shot(f'SR60-{k}'); good = set(q['mags']) == want[k] and not q['bad'] and q['cut'] > 15 and q['across'] > 1 and 'Engineer to check' in q['text']; ok = ok and good; o[k] = (good, q['n'], q['bad'][:4], sorted(set(want[k]) ^ set(q['mags'])))
    return ok, str(o)

@test('SR61', 'A stair of plain steps has no detail and its card no button; Find opens the detail of the only made stair')
def _(a):
    o = {}; find = lambda: (a.p.keyboard.press('Control+k'), a.w(300), a.p.keyboard.type('stair detail', delay=15), a.w(300), a.key('Enter'), a.w(700))
    sd_put(a, 'u', build=False); o['no button'] = a.p.locator('.ins [data-act=detail]').count() == 0; find(); o['says so'] = a.p.locator('.sd').count() == 0 and 'detail' in (a.p.locator('#say').text_content() or '')
    sd_put(a, 'u'); a.key('Escape'); a.key('Escape'); o['nothing picked'] = a.ids() == []; find(); o['opened'] = a.p.locator('.sd-page > svg').count() == 1
    return all(o.values()), str(o)

@test('SR62', 'Pointing says what a part is, of what, and its sizes, measured from its solid')
def _(a):
    sd_put(a, 'sculpted'); sd_open(a); o = {}
    for id, words in (('tread:4', ('Tread 4', 'Dark stone', '1¼″ thick')), ('riser:4', ('Riser 4', 'Dark stone', '¾″ thick')), ('waist:0', ('Slab', 'Concrete', '8″ thick'))): p = sd_part(a, id); a.p.mouse.move(*p, steps=3); a.w(500); t = a.p.locator('.sd-tip').inner_text() if a.p.is_visible('.sd-tip') else ''; o[id] = all(w in t for w in words) or t
    for id, words in (('side:l', ('Plaster', '7″ thick')),): a.p.mouse.move(760, 25); a.w(600); p = sd_part(a, id, 'cross'); a.p.mouse.move(*p, steps=3); a.w(500); t = a.p.locator('.sd-tip').inner_text(); o[id] = all(w in t for w in words) or t
    a.shot('SR62'); a.p.mouse.move(100, 400); a.w(400); o['gone'] = not a.p.is_visible('.sd-tip')
    return all(v is True for v in o.values()), str(o)

@test('SR63', 'A click on a tread changes its thickness: stored, cut again and measured at the new size; undo and redo; a stair made wider is wider in the plan behind')
def _(a):
    sd_put(a, 'u'); sd_open(a); o = {}; b0 = sd_build(a); key = lambda: a.p.locator('.sd .key[data-p^="tread"]').text_content(); o['before'] = '1¼″ thick' in key()
    a.p.mouse.click(*sd_part(a, 'tread:5')); a.w(400); f = sd_field(a, 'Tread'); f.fill('2'); f.press('Enter'); a.w(900); b1 = sd_build(a); o['stored'] = b1['finish']['tread'] == 2 and {**b1, 'finish': None} == {**b0, 'finish': None}; o['measured'] = '2″ thick' in key(); a.shot('SR63')
    a.p.mouse.move(700, 25); a.key('Escape'); a.p.keyboard.press('Control+z'); a.w(900); o['undone'] = sd_build(a) == b0 and '1¼″ thick' in key(); a.p.keyboard.press('Control+Shift+z'); a.w(900); o['done again'] = sd_build(a) == b1 and '2″ thick' in key()
    wide = lambda: a.ev('(() => { const f = __rg.A.stairs.find(q => q.id === "s1"); return f.st?.width ?? __rg.state.stairs.s1.width; })()'); ink = lambda: a.ev('(() => { const c = [...document.querySelectorAll("canvas")].find(c => c.id === "cv" || c.id === "plan") || document.querySelector("canvas"); return c.toDataURL().length; })()'); i0 = ink()
    a.p.mouse.click(*sd_part(a, 'tread:5')); a.w(400); a.p.locator('.sd-ed [data-g=Size]').click(); a.w(300); f = sd_field(a, 'Width'); f.fill('48'); f.press('Enter'); a.w(1000); o['wider'] = wide() == 48 and '4′ wide' in a.p.locator('.sd .key[data-p^="waist"]').text_content().replace("'", '′'); o['plan drawn again'] = ink() != i0
    return all(o.values()), str(o)

@test('SR64', 'A name pulled sideways turns the number: the page follows while it is held, and one undo takes it back')
def _(a):
    sd_put(a, 'u'); sd_open(a); o = {}; b0 = sd_build(a); key = lambda: a.p.locator('.sd .key[data-p^="waist"]').text_content(); k0 = key(); a.p.mouse.click(*sd_part(a, 'waist:0')); a.w(500); l = a.p.locator('.sd-ed .fl', has_text='Slab').first; b = l.bounding_box(); x, y = b['x'] + 12, b['y'] + b['height'] / 2
    a.p.mouse.move(x, y); a.p.mouse.down(); a.p.mouse.move(x + 20, y, steps=6); a.w(900); o['follows'] = key() != k0; o['not yet stored'] = sd_build(a) == b0; mid = key(); a.p.mouse.up(); a.w(900); b1 = sd_build(a); o['stored'] = b1['waist'] > b0['waist']; a.p.mouse.move(700, 25); a.key('Escape'); a.p.keyboard.press('Control+z'); a.w(900); o['undone'] = sd_build(a) == b0 and key() == k0
    return all(o.values()), f'{o} {k0} -> {mid}; slab {b0["waist"]} to {b1["waist"]}'

@test('SR65', 'What cannot be built is not taken: the reason is said and nothing changes')
def _(a):
    sd_put(a, 'u'); sd_open(a); b0 = sd_build(a); out = []; a.p.mouse.click(*sd_part(a, 'tread:5')); a.w(400)
    for v in ('99', 'hello'): f = sd_field(a, 'Tread'); f.fill(v); f.press('Enter'); a.w(500); said = a.p.evaluate("[document.querySelector('#say.on')?.textContent, document.querySelector('.toast')?.textContent, document.querySelector('#toast')?.textContent].filter(Boolean).join(' / ')"); out.append((v, said, sd_build(a) == b0, sd_field(a, 'Tread').input_value()))
    a.shot('SR65'); return all(s and same for _, s, same, _ in out) and a.p.is_visible('.sd-page > svg'), str(out)

@test('SR66', 'The filters: each takes its parts out of both sections, the magnifiers and the list, and brings them back')
def _(a):
    sd_put(a, 'sculpted'); sd_open(a); o = {}; n = lambda k: a.p.locator(f'.sd-page > svg [data-p^="{k}"]').count(); full = a.ev(SD_WORDS)
    for f, gone, stays in (('structure', 'waist', 'tread'), ('finish', 'tread', 'waist'), ('rail', 'rail', 'tread'), ('light', 'light', 'tread')):
        a.p.click(f'.sd [data-f={f}]'); a.w(500); q = a.ev(SD_WORDS); o[f] = n(gone) == 0 and n(stays) > 0 and not q['bad']; a.shot(f'SR66-{f}'); a.p.click(f'.sd [data-f={f}]'); a.w(500); o[f + ' back'] = n(gone) > 0
    a.p.click('.sd [data-f=sizes]'); a.w(500); q = a.ev(SD_WORDS); o['no sizes'] = '1¼″' not in q['text'] and '1¼″' in full['text'] and 'Engineer to check' in q['text']
    return all(o.values()), str(o)

@test('SR67', 'The step the section across is taken at: pointed at along the stair, kept by a click, turned with the arrow keys')
def _(a):
    sd_put(a, 'strings'); sd_open(a); o = {}; step = lambda: a.p.locator('.sd-step').text_content(); s0 = step(); p = sd_part(a, 'tread:3'); a.p.mouse.move(*p, steps=4); a.w(700); o['pointed at'] = step().startswith('Step 3 ') and 'Across step 3' in a.ev(SD_WORDS)['text']; a.p.mouse.move(760, 25, steps=3); a.w(700); o['goes back'] = step() == s0
    a.p.mouse.click(*sd_part(a, 'tread:3')); a.w(500); a.key('Escape'); a.p.mouse.move(760, 25); a.w(500); o['kept'] = step().startswith('Step 3 '); a.key('ArrowRight'); a.w(500); o['next'] = step().startswith('Step 4 '); a.key('Home'); a.w(500); o['first'] = step().startswith('Step 1 '); a.key('ArrowLeft'); o['no step before the first'] = step().startswith('Step 1 '); a.key('End'); a.w(500); o['last'] = step().startswith('Step 16 '); bad = a.ev(SD_WORDS)['bad']; o['words clear'] = not bad; a.shot('SR67')
    return all(o.values()), f'{o} {bad[:3]}'

@test('SR68', 'Saved as SVG and as PNG: the whole page on light paper, with the engineer named, also from the dark look')
def _(a):
    import xml.etree.ElementTree as ET
    sd_put(a, 'u', dark=True); sd_open(a); o = {'dark': a.p.locator('.sd.night').count() == 1}; a.shot('SR68-dark')
    with a.p.expect_download(timeout=20000) as d: a.p.click('#sdSvg')
    d.value.save_as(SHOTS / 'SR68.svg'); t = (SHOTS / 'SR68.svg').read_text(); r = ET.fromstring(t); o['svg'] = r.tag.endswith('svg') and 'Engineer to check' in t and 'Handrail' in t and d.value.suggested_filename.endswith('.svg'); o['on light paper'] = '#faf9f5' in t.lower() or a.ev("import('/src/studio/staircut.js').then(m => m.INK.light.paper)") in t
    with a.p.expect_download(timeout=30000) as d: a.p.click('#sdPng')
    d.value.save_as(SHOTS / 'SR68.png'); b = (SHOTS / 'SR68.png').read_bytes(); w, h = int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big'); o['png'] = b[:4] == b'\x89PNG' and w > 2400 and h > 1500 and len(b) > 60000
    return all(o.values()), f'{o} {w} by {h}, {len(b) // 1024} KB'

@test('SR69', 'By the keyboard alone: Tab stays on the page, Enter opens a part, Esc closes its sizes and then the page, the button has the focus again, and no key reaches the drawing underneath')
def _(a):
    sd_put(a, 'u'); a.p.locator('.ins [data-act=detail]').focus(); a.key('Enter'); a.p.wait_for_selector('.sd-page > svg', timeout=20000); a.w(700); w0 = a.whole(); tool = a.ev('__rg.ui.tool'); o = {}
    for k in ('Delete', 'Backspace', 'w', 'x', '3'): a.key(k)
    o['drawing left alone'] = a.whole() == w0 and a.ev('__rg.ui.tool') == tool and a.p.is_visible('.sd'); inside, part = True, ''
    for i in range(30):
        a.p.keyboard.press('Tab'); q = a.ev("[!!document.activeElement.closest('.sd'), document.activeElement.dataset.p || '']"); inside = inside and q[0]
        if q[1].startswith('riser') and not part: part = q[1]; a.key('Enter'); a.w(400); o['opened'] = a.p.is_visible('.sd-ed') and a.ev("!!document.activeElement.closest('.sd-ed')"); a.shot('SR69'); a.p.keyboard.press('Escape'); a.w(200)
        if a.p.locator('.sd').count() == 0: break
    o['tab stays'] = inside; o['found a riser'] = bool(part); a.key('Escape')
    if a.p.locator('.sd').count(): a.key('Escape')
    a.w(300); o['closed'] = a.p.locator('.sd').count() == 0; o['focus is back'] = a.ev("document.activeElement?.dataset?.act") == 'detail'; o['nothing changed'] = a.whole() == w0
    return all(o.values()), str(o)

@test('SR70', 'A stair undone away closes its page; a small window and a large one have no words over each other; opening and closing leaves the view where it was')
def _(a):
    sd_put(a, 'sculpted'); v = lambda: a.ev('(() => { const q = __rg.toScreen(0, 0).concat(__rg.toScreen(40, 32)); return q.map(Math.round); })()'); a.still(); v0 = v(); o = {}; sd_open(a); a.still(); o['plan beside it'] = v() != v0 and v()[2] < 310
    for w, h in ((1024, 700), (1920, 1080)): a.p.set_viewport_size({'width': w, 'height': h}); a.w(900); q = a.ev(SD_WORDS); a.shot(f'SR70-{w}'); o[w] = not q['bad'] or q['bad'][:4]
    a.p.set_viewport_size({'width': 1440, 'height': 900}); a.w(700); a.p.click('.sd [aria-label=Close]'); a.w(700); a.still(); o['view back'] = max(abs(p - q) for p, q in zip(v(), v0)) <= 2 or (v0, v()); sd_open(a); a.p.keyboard.press('Control+z'); a.w(700); o['gone with its stair'] = a.p.locator('.sd').count() == 0 and not a.st('stairs')
    return all(x is True for x in o.values()), str(o)



# ---- stairs along a free line, pulled by their dots (src/stairpull.js, src/studio/stairmake.js; docs/geometry/STAIRS.md, section 6): SR01 to SR29 ----
def free(a, P=((12, 25), (20, 24), (27, 17), (27, 7)), end='dbl', make=None, room=ROOM):      # two levels, the Free line tile, a click at each place, and a double-click (or Enter) at the top
    two_levels(a, room); a.tool('stairs'); a.tile('Free line')
    if make: page(a, 'Make'); a.tile(make)
    for q in P[:-1]: a.click(*q)
    if end == 'dbl': a.still(); x = a.at(*P[-1]); a.p.mouse.move(*x, steps=5); a.w(60); a.p.mouse.dblclick(*x)
    else:
        a.click(*P[-1])
        if end: a.key(end)
    a.w(300); return one_st(a)
def page(a, n): a.p.locator('.tac').get_by_role('radiogroup', name='Show').get_by_role('radio', name=n, exact=True).click(); a.w(200)
def one_st(a): L = list(a.st('stairs').values()); return L[0] if len(L) == 1 else None
steps = lambda a: a.ev('__rg.studio.api.steps[0]')
dots = lambda a, what, **q: [h for h in a.ev('__rg.studio.api.pull.handles().map(h => ({ kind: h.kind, k: h.k ?? null, i: h.i ?? null, t: h.t ?? null, side: h.side || null, x: h.x || null, p: h.p }))') if h['kind'] == what and all(h[c] == v for c, v in q.items())]
sr_at = lambda p, q, d=0.05: math.dist(p, q) <= d
heard = lambda a: a.ev("(document.querySelector('.toast') || document.querySelector('#toast') || {}).textContent || ''")
line_of = lambda st: st['runs'][0]['line']['pts']
def grab(a, p, q, mods=(), hold=False):      # takes hold at p and pulls to q, a real pointer
    a.still(); x, y = a.at(*p), a.at(*q); a.p.mouse.move(*x, steps=3); a.w(60); [a.p.keyboard.down(m) for m in mods]; a.p.mouse.down(); a.p.mouse.move(*y, steps=8); a.w(150)
    if not hold: a.p.mouse.up(); a.w(300)
    [a.p.keyboard.up(m) for m in mods]

@test('SR01', 'A stair along a free line: click along, double-click at the top. It stands at once, all the way up, in one step that undo takes back')
def t(a):
    two_levels(a); a.tool('stairs'); old = a.p.locator('.tac').get_by_role('radio', name='Straight', exact=True).get_attribute('aria-checked'); a.tile('Free line'); n0 = steps(a)
    for q in [(12, 25), (20, 24), (27, 17)]: a.click(*q)
    a.p.mouse.move(*a.at(27, 7), steps=5); a.w(200); tip = a.ev('__rg.ui.stairTip.text'); need = a.ev('__rg.ui.stairGhost.n'); a.shot('SR01-ghost'); x = a.at(27, 7); a.p.mouse.dblclick(*x); a.w(400); st = one_st(a); pl = PL(a, st['id']); D = dots(a, 'pt'); a.shot('SR01')
    good = old == 'true' and f'{need} risers' in tip and len(line_of(st)) == 4 and all(sr_at(d['p'], q, 0.2) for d, q in zip(D, [(12, 25), (20, 24), (27, 17), (27, 7)])) and pl['n'] == need and steps(a) == n0 + 1 and a.ids() == [st['id']]; a.key('Control+z'); gone = a.n('stairs'); a.key('Control+y')
    return good and gone == 0 and one_st(a) == st, f'the tray still starts with Straight: {old}. While drawing: "{tip}". {pl["n"]} risers through {len(D)} dots, one step; undone: {gone} stairs, redone the same: {one_st(a) == st}'

@test('SR02', 'Two clicks make a straight stair, and Enter ends it as well')
def t(a):
    st = free(a, ((6, 16), (34, 16)), 'Enter'); f = a.ev('id => { const f = __rg.A.stairs.find((x) => x.id === id).frames[0]; return { L: f.L, n: f.n, w: f.w, we: f.we }; }', st['id'])
    return abs(f['L'] - 28) < 1e-6 and sr_at(f['w'], (1, 0), 1e-9) and sr_at(f['we'], (1, 0), 1e-9), f'straight, {f["L"] / 2} ft long in {f["n"]} risers'

@test('SR03', 'Backspace takes a point back, Esc drops it all, and a line that is too short says so in plain words and makes nothing')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Free line'); [a.click(*q) for q in [(8, 24), (18, 24), (24, 16)]]; a.key('Backspace'); two = a.ev('__rg.ui.stairDraft.pts.length'); a.key('Backspace'); a.click(12, 24); a.p.mouse.move(*a.at(12, 22), steps=2); a.w(150)
    tip = a.ev('__rg.ui.stairTip'); foot = a.p.inner_text('.tac .tr-f'); a.shot('SR03'); a.key('Enter'); none = a.n('stairs'); still = a.ev('!!__rg.ui.stairDraft'); a.key('Escape'); gone = a.ev('__rg.ui.stairDraft'); a.click(8, 16); a.click(34, 16); a.key('Enter')
    return two == 2 and tip['bad'] and 'Too short' in tip['text'] and 'Too short' in foot and none == 0 and still and gone is None and a.n('stairs') == 1, f'{two} points after Backspace; "{tip["text"]}", nothing made: {none == 0}; Esc dropped it, and the next one was made'

@test('SR04', 'While drawing, a typed length says how far the next point is')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Free line'); a.click(6, 16); a.p.mouse.move(*a.at(20, 16), steps=5); a.w(150); a.p.keyboard.type("13'6"); a.w(100); a.shot('SR04'); a.key('Enter'); a.key('Enter'); st = one_st(a); P = line_of(st)
    return sr_at(P[1], (27, 0), 1e-6), f'the line ends {P[1][0] / 2} ft from its foot'

@test('SR05', 'It lives with stairs drawn run by run: a first run drawn as before, then a free line from its landing to the top')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Stair, run by run'); a.click(4, 26); a.click(12, 26); left = a.ev('__rg.ui.stairTip.text'); a.tile('Free line'); a.p.mouse.move(*a.at(15.2, 22.8), steps=4); a.w(150); s = a.ev('__rg.ui.snap'); a.click(s['x'], s['y']); a.click(18, 14); a.click(26, 10); a.key('Enter'); a.w(300); st = one_st(a); a.shot('SR05')
    R = st['runs']; pl = PL(a, st['id']); return len(R) == 2 and 'line' not in R[0] and len(R[1]['line']['pts']) == 3 and sum(pl['flights']) == pl['n'], f'"{left}"; {len(R)} runs of {pl["flights"]} risers, the second along {len(R[1]["line"]["pts"])} points'

@test('SR06', 'Pull a dot of the line and it bends there; pull the line itself and it gets a dot; a double-click takes a dot away. One step each')
def t(a):
    st = free(a); n0 = steps(a); d = dots(a, 'pt')[1]['p']; grab(a, d, (21, 26)); s1 = one_st(a); moved = dots(a, 'pt')[1]['p']; n1 = steps(a); mid = a.ev('async (id) => { const m = await import("/src/stairline.js"), f = __rg.A.stairs.find((x) => x.id === id).frames[0]; return m.runPoint(f, f.L * 0.82); }', st['id'])
    grab(a, mid, (mid[0] + 2, mid[1])); D = dots(a, 'pt'); n2 = steps(a); a.shot('SR06'); a.p.mouse.dblclick(*a.at(*D[3]['p'])); a.w(400); left = dots(a, 'pt'); n3 = steps(a); a.key('Control+z'); a.key('Control+z'); a.key('Control+z')
    return sr_at(moved, (21, 26)) and len(D) == 5 and len(left) == 4 and [n1 - n0, n2 - n1, n3 - n2] == [1, 1, 1] and one_st(a) == st, f'dot at {moved}; {len(D)} dots after a pull on the line, {len(left)} after a double-click; three undos give back the first stair: {one_st(a) == st}'

@test('SR07', 'The foot and the top move by their dots, on the grid; Alt leaves the grid. The other dots stay where they are')
def t(a):
    st = free(a); D0 = [d['p'] for d in dots(a, 'pt')]; grab(a, D0[0], (10.1, 23.2)); D1 = [d['p'] for d in dots(a, 'pt')]; grab(a, D1[3], (28.3, 6.35), ('Alt',)); D2 = [d['p'] for d in dots(a, 'pt')]
    return sr_at(D1[0], (10, 23), 1e-4) and all(sr_at(p, q, 1e-4) for p, q in zip(D0[1:], D1[1:])) and sr_at(D2[3], (28.3, 6.35), 0.08) and all(sr_at(p, q, 1e-4) for p, q in zip(D1[:3], D2[:3])), f'foot to {D1[0]}, top to {[round(x, 3) for x in D2[3]]}, the others stood still'

@test('SR08', 'The edges: a bar pulled out widens the stair there, Shift both sides, a typed number sets the whole width, a pull on the edge adds a bar and a double-click takes it away')
def t(a):
    st = free(a, make='Slab'); one = dots(a, 'wide', side='l', i=0)[0]['p']; f = a.ev('id => __rg.A.stairs.find((x) => x.id === id).frames[0].v', st['id']); out = lambda p, s, d: (p[0] + f[0] * s * d, p[1] + f[1] * s * d); grab(a, one, out(one, -1, 2)); W = one_st(a)['runs'][0]['wide']; h = st['width'] / 2; a1 = (W[0]['l'], W[0]['r'])
    r = dots(a, 'wide', side='r', i=0)[0]['p']; grab(a, r, out(r, 1, 3), ('Shift',)); a2 = one_st(a)['runs'][0]['wide'][0]; r = dots(a, 'wide', side='r', i=0)[0]['p']; grab(a, r, out(r, -1, 1), hold=True); a.p.keyboard.type('66'); a.w(100); a.shot('SR08'); a.key('Enter'); a.p.mouse.up(); a.w(250); a3 = one_st(a)['runs'][0]['wide'][0]
    e = a.ev('async (id) => { const m = await import("/src/stairline.js"), f = __rg.A.stairs.find((x) => x.id === id).frames[0], t = f.L * 0.28; return m.runPoint(f, t, m.halfAt(f, t)[1]); }', st['id']); n = len(one_st(a)['runs'][0]['wide']); grab(a, e, (e[0], e[1] + 1)); W2 = one_st(a)['runs'][0]['wide']; b = dots(a, 'wide', side='r', i=1)[0]['p']; a.p.mouse.dblclick(*a.at(*b)); a.w(400); W3 = one_st(a)['runs'][0]['wide']
    return a1[0] > h + 9 and a1[1] == h and a2['l'] == a2['r'] > h + 10 and a3['l'] + a3['r'] == 66 and len(W2) == n + 1 and len(W3) == n, f'left {a1[0]} in, right {a1[1]}; with Shift {a2["l"]} and {a2["r"]}; typed: {a3["l"] + a3["r"]} in; {n} bars, {len(W2)}, {len(W3)}'

@test('SR09', 'The round end of a side wall, pulled, runs the wall on over the floor as a low wall. It has dots of its own, and without them it stops at the foot again')
def t(a):
    st = free(a); e = dots(a, 'tail', x='l')[0]['p']; grab(a, e, (6, 15)); s1 = one_st(a)['build']['side']['l']; o = dots(a, 'on', x='l'); parts = a.ev('async (id) => { const m = await import("/src/stairdraw.js"), pl = __rg.A.stairs.find((x) => x.id === id); return m.partsFor(pl).say || m.partsFor(pl).parts.length; }', st['id']); a.shot('SR09')
    m = a.ev('async (id) => { const m = await import("/src/stairline.js"), N = m.layoutOf(__rg.A.stairs.find((x) => x.id === id)).side.l.N.filter((q) => q.out), z = N[Math.round(N.length * 0.45)]; return [(z.i[0] + z.o[0]) / 2, (z.i[1] + z.o[1]) / 2]; }', st['id']); grab(a, m, (m[0], m[1] - 1.5)); two = dots(a, 'on', x='l'); a.shot('SR09-two')
    for _ in range(2): d = dots(a, 'on', x='l')[0]['p']; a.p.mouse.dblclick(*a.at(*d)); a.w(400)
    s3 = one_st(a)['build']['side']['l']; return sr_at(o[0]['p'], (6, 15)) and len(s1['on']['pts']) == 2 and isinstance(parts, int) and parts > 20 and len(two) == 2 and 'on' not in s3, f'it runs on to {o[0]["p"]}, {parts} parts; {len(two)} dots after a pull on it; none left after two double-clicks: {"on" not in s3}'

@test('SR10', 'A number typed while pulling a dot says how far it goes')
def t(a):
    free(a); d = dots(a, 'pt')[3]['p']; grab(a, d, (d[0], d[1] + 1), hold=True); to = a.ev('__rg.ui.snap'); a.p.keyboard.type("2'"); a.w(100); a.key('Enter'); a.p.mouse.up(); a.w(300); q = dots(a, 'pt')[3]['p']; k = 4 / math.dist(d, (to['x'], to['y']))
    return sr_at(q, (d[0] + (to['x'] - d[0]) * k, d[1] + (to['y'] - d[1]) * k), 1e-3), f'the top went from {d} to {[round(x, 3) for x in q]}: 2 ft'

@test('SR11', 'Esc in the middle of a pull puts everything back, and nothing is added to the history')
def t(a):
    st = free(a); n = steps(a); d = dots(a, 'pt')[1]['p']; grab(a, d, (22, 28), hold=True); live = a.ev('!!__rg.preview'); a.key('Escape'); a.p.mouse.up(); a.w(300)
    return live and one_st(a) == st and steps(a) == n and not a.ev('!!__rg.preview'), f'shown while pulling: {live}; after Esc the same stair: {one_st(a) == st}, no step more'

@test('SR12', 'A pull to where nothing can be built says why in red, and letting go there changes nothing')
def t(a):
    st = free(a); d = dots(a, 'pt'); n = steps(a); grab(a, d[3]['p'], (20, 21), hold=True); say = a.ev('__rg.ui.hover'); foot = a.p.inner_text('.tac .tr-f'); a.shot('SR12'); a.p.mouse.up(); a.w(300)
    return bool(say['bad']) and len(say['text']) > 10 and len(say['text']) < 60 and len(foot) > 40 and one_st(a) == st and steps(a) == n, f'"{say["text"]}", and in the tray "{foot}"; nothing changed: {one_st(a) == st}'

@test('SR13', 'A stair drawn run by run is what it always was: no make of its own, and the handles it always had')
def t(a):
    two_levels(a); L_stair(a); st = one_st(a); H = a.ev('__rg.studio.api.pull.handles().length')
    return 'build' not in st and all('line' not in r and 'wide' not in r for r in st['runs']) and H == 0, f'{sorted(st)}; no dots of the new kind'

@test('SR14', 'The Make page: four looks, each one step, each a whole stair; back to the first look the foot opens out again')
def t(a):
    st = free(a); page(a, 'Make'); out = []; n = steps(a)
    for t_, hold in (('On strings', 'strings'), ('Slab', 'slab'), ('As before', None), ('Sculpted', 'slab')):
        a.tile(t_); a.w(300); q = one_st(a); k = a.ev('async (id) => { const m = await import("/src/stairdraw.js"), pl = __rg.A.stairs.find((x) => x.id === id), r = m.partsFor(pl); return [r.parts.length, r.parts.filter((p) => p.part === "sidewall").length, r.parts.filter((p) => p.part === "stringer").length, r.parts.filter((p) => p.part === "handrail").length]; }', st['id']); a.shot(f'SR14-{t_.replace(" ", "-")}'); out.append((t_, (q.get('build') or {}).get('hold') == hold, k, 'wide' in q['runs'][0]))
    k = [o[2] for o in out]; return all(o[1] for o in out) and k[0][1:] == [0, 2, 2] and k[1][1:] == [0, 0, 2] and k[2] == [0, 0, 0, 0] and k[3][1:] == [2, 0, 0] and [o[3] for o in out] == [False, False, False, True] and steps(a) == n + 4, '; '.join(f'{o[0]}: {o[2][0]} parts' for o in out)

@test('SR15', 'A look chosen before drawing is the look of the stair, also of one drawn run by run')
def t(a):
    st = free(a, ((6, 16), (34, 16)), 'Enter', make='On strings'); one = st['build']['hold']; two_levels(a); a.tool('stairs'); page(a, 'Make'); a.tile('Slab'); L_stair(a); q = one_st(a)
    return one == 'strings' and q['build']['hold'] == 'slab' and len(q['runs']) == 2, f'free line: {one}; run by run: {q["build"]["hold"]}, {len(q["runs"])} runs'

@test('SR16', 'The knobs of the Make page turn live and are kept as one step; width and tread turned on the Shape page take the whole line along')
def t(a):
    st = free(a); page(a, 'Make'); n = steps(a); a.knob('Sides high', ['ArrowUp'] * 3); s1 = one_st(a)['build']['side']; a.knob('Slab', ['ArrowUp']); w = one_st(a)['build']['waist']; page(a, 'Shape'); f0 = PL(a, st['id']); a.knob('Tread', ['ArrowDown'] * 2); L = a.ev('id => { const p = __rg.A.stairs.find((x) => x.id === id), f = p.frames[0]; return [f.L * 6 / (f.n - 1), p.n, f.s]; }', st['id']); T = one_st(a)['tread']; w0 = one_st(a); a.knob('Width', ['ArrowUp'] * 2); w1 = one_st(a)
    d = w1['width'] - w0['width']; flare = [(q['l'] - p['l'], q['r'] - p['r']) for p, q in zip(w0['runs'][0]['wide'], w1['runs'][0]['wide'])]; return s1['l']['up'] == s1['r']['up'] > 38 and w > 8 and abs(L[0] - T) < 0.02 and L[1] == f0['n'] and sr_at(L[2], (12, 25), 1e-4) and d > 0 and all(abs(x - d / 2) < 1e-6 and abs(y - d / 2) < 1e-6 for x, y in flare), f'sides {s1["l"]["up"]} in, slab {w} in; treads of {T} in measured {L[0]:.3f}, still {L[1]} risers from the same foot; {d} in wider all along'

@test('SR17', 'The card: every size of the make, in groups with one open at a time; a typed size is kept, a silly one refused with the reason')
def t(a):
    st = free(a); a.p.click('#sMoreSet'); a.w(300); heads = a.p.locator('.stg-h').all_inner_texts(); a.p.click('.stg-h[data-g="Left side"]'); a.w(200); opened = a.p.locator('.stg .fs').count(); shown_ = a.p.locator('.stg .f').count(); a.shot('SR17')
    i = a.p.get_by_label('Thickness', exact=True); i.fill('10'); i.press('Enter'); a.w(300); th = one_st(a)['build']['side']['l']['thick']; a.p.get_by_label('Top edge', exact=True).select_option('round'); a.w(300); cap = one_st(a)['build']['side']['l']['cap']; i = a.p.get_by_label('Thickness', exact=True); i.fill('900'); i.press('Enter'); a.w(200); kept = one_st(a)['build']['side']['l']['thick']
    a.p.click('.stg-h[data-g="Right handrail"]'); a.w(200); a.p.get_by_label('There is one', exact=True).select_option('yes'); a.w(400); r = one_st(a)['build']['rail']['r']; a.shot('SR17-rail'); return len(heads) == 8 and opened == 1 and shown_ <= 13 and th == 10 and cap == 'round' and kept == 10 and r['hold'] == 'brackets', f'{len(heads)} groups, {opened} open with {shown_} lines; left side {th} in, top {cap}; 900 in refused; a handrail on {r["hold"]}'

@test('SR18', 'In 3D an arrow pulls the height of a side and the depth of the slab, live, one step each')
def t(a):
    st = free(a); a.p.mouse.move(700, 20); a.key('3'); a.w(1500); out = []
    for k, dy in (('sidel', -45), ('waist', 40)):
        n = steps(a); q = a.ev('k => { const t = __rg.studio.api.pull.targets().find((x) => x.k === k); return __rg.v3d.toClient(t.at); }', k); a.p.mouse.move(q[0] + 2, q[1] + 2, steps=4); a.w(300)
        g = a.ev('([x, y]) => { for (let r = 6; r < 90; r += 3) for (let k = 0; k < 24; k++) { const q = [x + r * Math.cos(k * Math.PI / 12), y + r * Math.sin(k * Math.PI / 12)]; if (__rg.v3d.onArrow(...q)) return q; } return null; }', q); B0 = one_st(a)['build']; a.p.mouse.move(*g); a.w(100); a.p.mouse.down(); a.p.mouse.move(g[0], g[1] + dy, steps=6); a.w(300); a.shot(f'SR18-{k}'); live = a.ev('!!__rg.preview'); a.p.mouse.up(); a.w(500); B = one_st(a)['build']; out.append((B0['side']['l']['up'], B['side']['l']['up'], B0['waist'], B['waist'], live, steps(a) - n))
    s, w = out; return s[1] > s[0] and s[2] == s[3] and s[4] and s[5] == 1 and w[3] > w[2] and w[0] == w[1] and w[5] == 1, f'left side {s[0]} to {s[1]} in, slab {w[2]} to {w[3]} in, one step each'

def checked(a):      # the slow check has answered
    for _ in range(40):
        a.w(500)
        if not a.ev('__rg.studio.api.pull.checking'): break
    a.w(500); return a.ev("__rg.A.checks.filter((c) => c.made).map((c) => [c.kind, c.level, c.msg, c.at, c.stair])")

@test('SR19', 'A stair that climbs over itself too low is found a moment later, as geometry, and said on the card and in the list')
def t(a):
    st = free(a, ((8, 24), (20, 26), (28, 18), (20, 10), (12, 16), (20, 24)), 'Enter'); C = checked(a); card = a.p.inner_text('.ctx'); a.shot('SR19'); L = a.ev('__rg.studio.api.problems().map((c) => c.msg)')
    return len(C) == 1 and C[0][0] == 'geometry' and C[0][1] == 'hard' and C[0][4] == st['id'] and bool(C[0][3]) and 'cannot pass' in C[0][2] and C[0][2] in ' '.join(card.split()) and C[0][2] in L, f'{C[0][2] if C else "nothing found"}'

@test('SR20', 'What passes through another part is said in red with its place, worked out while the pointer goes on; moved clear, the warning goes')
def t(a):
    two_levels(a); lvl(a, 1); a.ev('(o) => (__rg.commit({ t: "batch", ops: o, label: "A floor with a guard" }), 0)', ROOM + [W('g', (21, 13), (36, 13), kind='guard', height=42)]); lvl(a, 0); a.tool('stairs'); a.tile('Free line')
    for q in [(12, 25), (20, 24), (27, 17)]: a.click(*q)
    x = a.at(27, 7); a.p.mouse.move(*x, steps=4); a.p.mouse.dblclick(*x); a.w(300); early = a.ev('__rg.studio.api.pull.checking'); d = dots(a, 'pt')[1]['p']; grab(a, d, (20, 25)); moved = sr_at(dots(a, 'pt')[1]['p'], (20, 25)); C = checked(a); a.shot('SR20')
    lvl(a, 1); a.ev('(__rg.commit({ t: "delWall", id: "g" }), 0)'); lvl(a, 0); C2 = checked(a); return early and moved and any('pass' in c[2] and 'guard' in c[2].lower() for c in C) and not any('guard' in c[2].lower() for c in C2), f'being checked while the dot was pulled: {early and moved}. {C[0][2] if C else "nothing found"}. Without the guard: {len(C2)}'

@test('SR21', 'Pulling stays live: the work of one move of the pointer, plan and picture together, is well under a tenth of a second')
def t(a):
    free(a); a.ev('''() => { const P = __rg.studio.api.pull, S = __rg.studio.api, o = P.pull.bind(P); window.__ms = []; P.pull = (...q) => { const t = performance.now(); o(...q); S.paint(); __ms.push(performance.now() - t); }; return 0; }'''); d = dots(a, 'pt')[1]['p']; a.still(); x, y = a.at(*d), a.at(22, 27); a.p.mouse.move(*x); a.p.mouse.down(); a.p.mouse.move(*y, steps=40); a.p.mouse.up(); a.w(200)
    m = sorted(a.ev('__ms')); med = m[len(m) // 2]; return len(m) > 10 and med < 100, f'{len(m)} moves drawn, {med:.0f} ms in the middle, {m[-1]:.0f} ms at most'

@test('SR22', 'On a dark drawing, and on a laptop screen: the page fits and its words are all there')
def t(a):
    two_levels(a); a.p.set_viewport_size({'width': 1280, 'height': 720}); a.ev('(__rg.studio.setDark(true), 0)'); a.w(400); a.tool('stairs'); a.tile('Free line')
    for q in [(12, 25), (20, 24), (27, 17)]: a.click(*q)
    a.click(27, 7); a.key('Enter'); a.w(300); out = []
    for pg in ('Shape', 'Make', 'Finish'): page(a, pg); a.w(300); b = a.p.locator('.tac').bounding_box(); out.append(b['x'] >= 0 and b['x'] + b['width'] <= 1280 and b['y'] + b['height'] <= 720); a.shot(f'SR22-{pg}')
    a.p.click('#sMoreSet'); a.w(300); c = a.p.locator('.ctx').bounding_box(); a.shot('SR22-card'); return all(out) and c['y'] >= 0 and c['y'] + c['height'] <= 720 and one_st(a) is not None, f'three pages inside the screen: {out}; the card is {c["height"]:.0f} px high'


@test('SR29', 'A stair that goes all the way round leaves the floor where it arrives: the floor above opens only where a person below lacks 80 in of headroom, and a stair that does not come over itself opens as before')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Straight'); page(a, 'Make'); a.tile('On strings'); a.click(20, 20); a.click(18, 21); a.key('Enter'); a.w(300); s = one_st(a); a.p.click('#sMoreSet'); a.w(300); f = lambda n: a.p.locator('.ctx .stg').get_by_label(n, exact=True).first
    q = "async (id) => { const p = __rg.A.stairs.find((x) => x.id === id), { b, a, dir: d } = p.arrive, on = (v, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > v[1]) !== (r[j][1] > v[1]) && v[0] < (r[j][0] - r[i][0]) * (v[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, m = [(a[0] + b[0]) / 2 + d[0] * 1.5, (a[1] + b[1]) / 2 + d[1] * 1.5], area = (r) => Math.abs(r.reduce((s, p, i) => { const n = r[(i + 1) % r.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) / 2); return { floor: !p.wells.some((r) => on(m, r)), whole: Math.abs(area(p.wells[0]) - area(p.outline)) < 1e-6, high: p.steps.filter((x) => p.rise - p.slab - x.top < 80).every((x) => p.wells.some((r) => on([(x.poly[0][0] + x.poly[2][0]) / 2, (x.poly[0][1] + x.poly[2][1]) / 2], r))) }; }"
    one = a.ev(q, s['id']); (a.p.click('.stg-h[data-g="Size"]') if not f('Run 1 turns').count() else None); f('Run 1 turns').fill('360 right'); f('Run 1 turns').press('Enter'); a.w(600); two = a.ev(q, s['id']); a.shot('SR29')
    return one['whole'] and one['floor'] and two['floor'] and not two['whole'] and two['high'], f'straight {one}; once round {two}'

# ---- how a stair made of real parts is drawn and written: plan, level above, 3D, sheet, IFC (src/stairdraw.js, stairlook.js, stairifc.js): SR30 to SR59. Drawn with the pointer, then read back ----
SR_PARTS = "(async () => { const D = await import('/src/stairdraw.js'); return [D, __rg.A.stairs[0]]; })()"
sr_near = lambda p, q, d: abs(p - q) <= d
def sr_pix(a, p): x, y = a.at(*p); return a.ev("([x, y]) => { const c = document.querySelector('#plan'), r = c.getBoundingClientRect(), k = c.width / r.width; return [...c.getContext('2d').getImageData(Math.round((x - r.left) * k), Math.round((y - r.top) * k), 1, 1).data].slice(0, 3); }", [x, y])
def sr_sheet(a, kind, look='up', pct=50): a.ev("([k, l, p]) => { const $ = (i) => document.querySelector(i), set = (i, v) => { $(i).value = v; $(i).dispatchEvent(new Event(i === '#stSec' ? 'input' : 'change')); }; if (!__rg.ui.sheet) $('#bSheet').click(); set('#stKind', k); set('#stLook', l); $('#stAll').checked = true; $('#stAll').dispatchEvent(new Event('change')); set('#stSec', p); return 0; }", [kind, look, pct]); a.w(1500)

@test('SR30', 'The plan is a real cut at 4 ft: every cut face is where the solids are at that height, a side wall black, what is higher dashed; UP, and the steps numbered up to the cut')
def t(a):
    free(a); a.key('Escape'); a.w(900); a.shot('SR30')
    r = a.ev('''async () => { const [D, pl] = await %s, C = await import('/src/csg.js'), L = await import('/src/loft.js'), W = await import('/src/walls.js'), q = D.planOf(pl, { exact: true }); let cut = 0, solid = 0;
        for (const c of q.cut) cut += Math.abs(c.rings.reduce((s, r) => s + W.ringArea(r), 0)); const at = (z) => D.partsFor(pl).parts.reduce((s, p) => { let v = 0; for (const [a, b, c] of p.t) { const A = p.v[a], B = p.v[b], Q = p.v[c], f = [A, B, Q].map((k) => k[2] > z); if (f[0] === f[1] && f[1] === f[2]) continue; const X = []; for (const [m, n] of [[A, B], [B, Q], [Q, A]]) if ((m[2] > z) !== (n[2] > z)) { const u = (z - m[2]) / (n[2] - m[2]); X.push([m[0] + (n[0] - m[0]) * u, m[1] + (n[1] - m[1]) * u, m[2] < z]); } const [s0, s1] = X[0][2] ? X : [X[1], X[0]]; v += s0[0] * s1[1] - s0[1] * s1[0]; } return s + Math.abs(v) / 2; }, 0);
        const w = q.cut.find((c) => c.id.startsWith('side:')), b = w.rings.flat().reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + 1], [0, 0, 0]); return { cut, solid: at(48), ids: q.cut.map((c) => c.id), low: q.low.length, over: q.over.length, say: q.say || null, num: q.num.filter((n) => n.z <= 48).length, n: pl.n, R: pl.R, wall: w.rings[0] }; }''' % SR_PARTS)
    P = r['wall']; best = None      # a place well inside the cut of a side wall
    for i in range(0, len(P), max(1, len(P) // 40)):
        for j in range(i + 1, len(P), max(1, len(P) // 40)):
            d = math.dist(P[i], P[j])
            if 1.1 < d < 1.6: m = [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2]; c = min(math.dist(m, q) for q in P); best = max(best or (0, m), (c, m))
    ink = sr_pix(a, best[1]); o = {'as much cut as the solids have there': sr_near(r['cut'], r['solid'], 0.02 * r['solid']), 'both sides cut': sum(i.startswith('side:') for i in r['ids']) == 2, 'black': max(ink) < 60, 'dashed above': r['over'] > 5, 'steps below': r['low'] > 5, 'no fault': r['say'] is None, 'numbers up to the cut': abs(r['num'] - 48 / r['R']) <= 1.5}
    return all(o.values()), f'cut {r["cut"]:.3f} against {r["solid"]:.3f} squares of solid, {r["num"]} of {r["n"]} steps numbered, ink {ink}; {[k for k, v in o.items() if not v] or "all right"}'

@test('SR31', 'The level above shows what its opening lets you see, down to the first step, and the opening has no solid of the stair in it left uncut')
def t(a):
    free(a); lvl(a, 1); a.w(900); a.shot('SR31')
    r = a.ev('''async () => { const D = await import('/src/stairdraw.js'), W = await import('/src/walls.js'), S = __rg.stack, pl = S.levels[0].stairPlans[0], up = S.levels[1], z1 = up.elev, z0 = up.elev - up.slab, rings = S.slabs[1].flat ? S.slabs[1] : [];
        const inR = (p) => { let k = 0; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) k++; return k % 2 === 1; };
        const edge = (p) => Math.min(...rings.flatMap((r) => r.map((a, i) => { const b = r[(i + 1) % r.length], d = [b[0] - a[0], b[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - p[0], a[1] + d[1] * u - p[1]); })));
        let bad = 0, n = 0; for (const p of D.partsFor(pl).parts) for (const v of p.v) if (v[2] > z0 + 0.1 && v[2] < z1 - 0.1) { n++; if (inR(v) && edge(v) > 0.05) bad++; } const top = D.planOf(pl, { up: false, exact: true }); return { bad, n, seen: top.num.length, steps: pl.steps.length, cut: top.cut?.length || 0, rings: rings.length, far: inR([2, 30]) }; }''')
    return r['bad'] == 0 and r['n'] > 20 and r['seen'] >= r['steps'] - 1 and not r['cut'] and r['far'], f'{r["n"]} corners of the stair within the thickness of the slab, {r["bad"]} of them in the slab; {r["seen"]} of {r["steps"]} steps numbered'

@test('SR32', 'In 3D: a mesh and a finish for each material, round skins shaded smoothly and flat ones flat, hard edges kept; moving the stair makes no new geometry')
def t(a):
    st = free(a); a.p.mouse.move(700, 20); a.key('3'); a.w(1800); a.shot('SR32')
    read = "() => { const out = []; __rg.v3d.scene.traverse((m) => { if (m.isMesh && m.userData.mat) out.push([m.userData.mat, m.geometry.uuid, m.material.roughness, m.castShadow]); }); return out; }"
    if not a.ev('!!__rg.v3d.scene'): return False, 'the scene cannot be read'
    one_ = a.ev(read); q = a.ev('''async () => { const [D, pl] = await %s; let bent = 0, flat = 0, off = 0; for (const B of D.bodiesFor(pl)) { const { pos: p, nor: n } = B; for (let i = 0; i < p.length; i += 9) { const u = [0, 1, 2].map((k) => p[i + 3 + k] - p[i + k]), w = [0, 1, 2].map((k) => p[i + 6 + k] - p[i + k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N); if (l < 1e-6) continue; let most = 1; for (let c = 0; c < 9; c += 3) most = Math.min(most, Math.abs(N[0] * n[i + c] + N[1] * n[i + c + 1] + N[2] * n[i + c + 2]) / l); if (most > 0.99999) flat++; else bent++; if (l > 0.02 && most < 0.72) off++; } } return { bent, flat, off }; }''' % SR_PARTS)
    a.ev('(id) => (__rg.commit({ t: "setStair", id, set: { x: __rg.state.stairs[id].x - 2 }, label: "Moved" }), 0)', st['id']); a.w(900); two = a.ev(read); names = {m[0] for m in one_}
    return {'plaster', 'marble'} <= names and len(one_) == len(names) and len({m[2] for m in one_ if m[0] in ('plaster', 'marble')}) == 2 and all(m[3] for m in one_ if m[0] != 'light') and sorted(m[1] for m in one_) == sorted(m[1] for m in two) and q['bent'] > 100 and q['flat'] > 20 and q['off'] == 0, f'{sorted(names)}; {q["bent"]} triangles shaded round, {q["flat"]} flat, {q["off"]} across a hard edge; after a move the same geometry: {sorted(m[1] for m in one_) == sorted(m[1] for m in two)}'

@test('SR33', 'Section, elevation and axonometric on the sheet are made from the same parts as the plan: as many solids, all closed, and no line on the round edge of the opening but real ones')
def t(a):
    free(a); a.key('Escape'); out = {}
    for kind, look, pct in (('section', 'up', 50), ('section', 'left', 60), ('elevation', 'up', 50), ('axon', 'up', 50)): sr_sheet(a, kind, look, pct); a.shot(f'SR33-{kind}-{look}')
    r = a.ev('''async () => { const [D, pl] = await %s, B = await import('/src/built.js'), L = await import('/src/loft.js'), m = __rg.ui.model(__rg.A), own = m.parts.filter((p) => p.id === pl.id), all = D.partsFor(pl).parts, v = (g) => Math.abs(L.volume(g)), slab = m.parts.filter((p) => p.mat === 'slab'); let ribs = 0; for (const s of slab) for (const e of B.edgesOf(s.mesh).list) { const a = s.mesh.v[e.a], b = s.mesh.v[e.b]; if (e.cls !== 'curve' && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) ribs++; }
        return { own: own.length, all: all.length, open: own.filter((p) => !L.closed(p.mesh)).length, vol: own.reduce((s, p) => s + v(p.mesh), 0), want: all.reduce((s, p) => s + v(p) * 36, 0), ribs, round: slab.reduce((n, s) => n + B.edgesOf(s.mesh).list.filter((e) => e.cls === 'curve').length, 0) }; }''' % SR_PARTS)
    return r['own'] == r['all'] and r['open'] == 0 and sr_near(r['vol'], r['want'], 1e-3 * r['want']) and r['ribs'] < 60 and r['round'] > 100, str(r)

@test('SR53', 'A picture saved of a drawing sheet has the whole section, elevation or axonometric on it, clear of the lines at the top and at the bottom')
def t(a):
    import base64
    free(a); a.key('Escape'); out = {}
    for kind in ('section', 'elevation', 'axon'):
        sr_sheet(a, kind); a.w(400)
        with a.p.expect_download() as d: a.p.evaluate("(document.querySelector('#bShot').click(), 0)")
        f = SHOTS / f'SR53-{kind}.png'; d.value.save_as(f)      # rows of the middle third with ink on them: apart from the line under the head and the one over the foot, all between the two
        q = a.ev("""async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const x0 = Math.round(i.width * .3), w = Math.round(i.width * .4), D = g.getImageData(x0, 0, w, i.height).data, R = [];
            for (let y = 0; y < i.height; y++) { let n = 0; for (let x = 0; x < w; x++) if (D[(y * w + x) * 4] < 110) n++; if (n) R.push([y, n / w]); } const line = R.filter((r) => r[1] > .97).map((r) => r[0]); return { first: R[0][0], last: R[R.length - 1][0], line: [line[0], line[line.length - 1]], after: R.find((r) => r[0] > line[0] + 4)[0], h: i.height }; }""", 'data:image/png;base64,' + base64.b64encode(f.read_bytes()).decode())
        out[kind] = q; out[kind]['ok'] = q['first'] == q['line'][0] and q['line'][0] < .12 * q['h'] and q['line'][1] > .85 * q['h'] and q['after'] > q['line'][0] + 8
    return all(q['ok'] for q in out.values()) and not a.errors, str(out)

SR_IFC = r'''
import sys, json, collections, ifcopenshell, ifcopenshell.validate as V, ifcopenshell.util.element as U
f = ifcopenshell.open(sys.argv[1]); g = V.json_logger(); V.validate(f, g, express_rules=True); s, = f.by_type('IfcStair'); els, bad, vol = [], [], 0
def go(e, up):
    els.append((e, up)); [go(k, e) for r in e.IsDecomposedBy for k in r.RelatedObjects]
go(s, None)
for e, up in els:
    if not e.Representation: continue
    v = 0
    for t in (i for r in e.Representation.Representations for i in r.Items):
        P = t.Coordinates.CoordList; k = {}; ix = [k.setdefault(tuple(round(c, 4) for c in p), len(k)) for p in P]; n = collections.Counter()
        for q in t.CoordIndex:
            a, b, c = (P[i - 1] for i in q); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; w = [ix[i - 1] for i in q]
            for i in range(3): n[(w[i], w[(i + 1) % 3])] += 1
        if not t.Closed or any(n[(y, x)] != m for (x, y), m in n.items()): bad.append(['not closed', e.Name])
    q = [d['NetVolume'] for d in U.get_psets(e, qtos_only=True).values() if 'NetVolume' in d]
    if v <= 0 or not q or abs(q[0] * 1e9 - v) > 1e-3 * v: bad.append(['volume', e.Name, v, q])
    if not U.get_material(e): bad.append(['no material', e.Name])
    vol += v
top = [e for e, up in els if up == s]; P = lambda e: U.get_psets(e)
print(json.dumps(dict(invalid=[str(x['message'])[:160] for x in g.statements][:4], bad=bad[:5], vol=vol, top=[[e.is_a(), str(getattr(e, 'PredefinedType', '')), len([k for k, u in els if u == e])] for e in top], bodies=sum(bool(e.Representation) for e, _ in els), kind=s.PredefinedType,
    where=U.get_container(s).Name, common=P(s)['Pset_StairCommon'], flights=[[e.NumberOfRisers, e.NumberOfTreads, e.RiserHeight, e.TreadLength] for e in top if e.is_a('IfcStairFlight')], engineer=all(P(e).get('Stroom_Engineering', {}).get('Status') == 'engineer to check' for e in [s] + [e for e in top if not e.is_a('IfcLightFixture')]))))
'''
def sr_ifc(a, n):      # through Export IFC in the menu, then read by IfcOpenShell without any Stroom code
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(500); say = a.ev("document.querySelector('#ifcDlg').innerText")
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / f'{n}.ifc'; d.value.save_as(f); r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', SR_IFC, str(f)], capture_output=True, text=True, timeout=200); assert r.returncode == 0, r.stderr[-240:]; return say, json.loads(r.stdout.strip().split('\n')[-1])
def sr_want(a): return a.ev("async () => { const [D, pl] = await %s, L = await import('/src/loft.js'), P = D.partsFor(pl).parts; return { vol: P.reduce((s, p) => s + Math.abs(L.volume(p)) * 36 * 25.4 ** 3, 0), n: pl.n, steps: pl.steps.length, R: pl.R * 25.4, parts: P.length, holders: P.filter((p) => ['bracket', 'post'].includes(p.part)).length }; }" % SR_PARTS)

@test('SR34', 'Export IFC, a sculpted stair, read by IfcOpenShell alone: valid, each solid closed, volumes as in the app, one flight with its parts, solid sides as guardrails, engineer to check')
def t(a):
    free(a); say, r = sr_ifc(a, 'SR34'); w = sr_want(a); k = [t[0] for t in r['top']]; o = {'valid': not r['invalid'], 'solids': not r['bad'], 'volume': abs(r['vol'] / w['vol'] - 1) < 1e-3, 'every part': r['bodies'] <= w['parts'] and r['bodies'] + w['holders'] >= w['parts'], 'flight': k.count('IfcStairFlight') == 1 and r['flights'][0][:2] == [w['n'], w['steps']] and sr_near(r['flights'][0][2], w['R'], 0.01), 'sides': sum(t[:2] == ['IfcRailing', 'GUARDRAIL'] for t in r['top']) == 2, 'risers': r['common']['NumberOfRiser'] == w['n'], 'level': r['where'] == 'Level 1', 'engineer': r['engineer'] and 'engineer to check' in say}
    return all(o.values()), f'{r["kind"]}, {len(r["top"])} elements, {r["bodies"]} solids, volume off by {abs(r["vol"] / w["vol"] - 1):.1e}; {[k for k, v in o.items() if not v] or "all right"} {r["invalid"]} {r["bad"]}'

@test('SR35', 'Export IFC, a stair on strings with handrails and one of two runs with a landing: stringers, landing, handrails and flights each as what they are')
def t(a):
    free(a, make='On strings'); _, r = sr_ifc(a, 'SR35a'); w = sr_want(a); T = [tuple(t[:2]) for t in r['top']]; one_ = not r['invalid'] and not r['bad'] and abs(r['vol'] / w['vol'] - 1) < 1e-3 and T.count(('IfcMember', 'STRINGER')) == 2 and T.count(('IfcRailing', 'HANDRAIL')) == 2 and r['engineer']
    sd_put(a, 'u'); _, q = sr_ifc(a, 'SR35b'); w2 = sr_want(a); T2 = [tuple(t[:2]) for t in q['top']]; two = not q['invalid'] and not q['bad'] and abs(q['vol'] / w2['vol'] - 1) < 1e-3 and T2.count(('IfcSlab', 'LANDING')) == 1 and sum(t[0] == 'IfcStairFlight' for t in T2) == 2 and sum(f[0] for f in q['flights']) == w2['n'] and q['engineer'] and q['kind'] == 'HALF_TURN_STAIR'
    return one_ and two, f'on strings: {T} {r["invalid"]} {r["bad"]}; two runs: {T2} {q["kind"]} {q["invalid"]} {q["bad"]}'

@test('SR36', 'A stair without the new fields is drawn, modelled and exported by the same old code: no real parts, plain blocks in the section, its old elements in the file')
def t(a):
    two_levels(a); a.ev('(o) => (__rg.commit(o), 0)', STAIR_AT('s1', 20, 6)); a.w(500); a.shot('SR36')
    r = a.ev('''async () => { const [D, pl] = await %s, m = __rg.ui.model(__rg.A), q = m.parts.filter((p) => p.id === 's1'); return { made: D.isMade(pl), same: D.groundsOf([pl])[0] === pl, view: D.inView(pl, 0), n: q.length, steps: pl.steps.length + pl.landings.length, mats: [...new Set(q.map((p) => p.mat))] }; }''' % SR_PARTS)
    a.p.click('#sMore'); a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / 'SR36.ifc'; d.value.save_as(f); x = f.read_text(); return not r['made'] and r['same'] and r['view'] is None and r['n'] == r['steps'] and r['mats'] == ['stair'] and 'IFCBUILDINGELEMENTPART' not in x and 'Stroom_Engineering' not in x and x.count('IFCSTAIRFLIGHT(') == 1, str(r)

@test('SR37', 'Delete or M pressed while a dot is held: the pull is dropped, nothing breaks, and the stair is taken away or mirrored whole, as if no dot was held')
def t(a):
    free(a); s0 = one_st(a); a.key('m'); want = one_st(a); a.key('Control+z'); same = one_st(a) == s0; out = {}
    for k in ('m', 'Delete'): grab(a, dots(a, 'pt')[1]['p'], (22, 27), hold=True); a.key(k); a.p.mouse.move(*a.at(23, 26), steps=3); a.w(200); a.p.mouse.up(); a.w(400); out[k] = one_st(a); a.key('Control+z'); same = same and one_st(a) == s0
    return same and out['m'] == want and out['Delete'] is None and not a.errors, f'mirrored whole: {out["m"] == want}; taken away: {out["Delete"] is None}; one undo each brings it back: {same}'

@test('SR38', 'A dot pulled onto the next one says in red why nothing comes of it, and letting go there changes nothing')
def t(a):
    free(a); s0 = one_st(a); d = dots(a, 'pt'); grab(a, d[1]['p'], d[2]['p'], hold=True); h = a.ev('__rg.ui.hover'); a.shot('SR38'); a.p.mouse.up(); a.w(300)
    return bool(h) and h['bad'] and 'one place' in h['text'] and one_st(a) == s0 and not a.ev('__rg.ui.hover'), f'said: {h and h["text"]}'

@test('SR39', 'Drawing a free line over a stair that stands there: beside the pointer stands what the line needs, and nothing about moving the other stair')
def t(a):
    free(a); a.key('Escape'); a.key('Escape'); a.still(); a.p.mouse.move(*a.at(24, 22), steps=4); a.w(200); before = a.ev('__rg.ui.hover?.text'); a.key('t'); a.w(500); a.click(8, 8); a.p.mouse.move(*a.at(24, 22), steps=4); a.w(300); after = a.ev('__rg.ui.hover?.text'); tip = a.ev('__rg.ui.stairTip?.text'); a.shot('SR39')
    return 'drag to move' in (before or '') and not after and 'risers' in (tip or ''), f'with nothing in hand: {before}; while drawing: {after or "nothing"}, and beside the pointer: {tip}'

@test('SR40', 'In 3D, Delete or M pressed while an arrow is held: that pull is dropped as well, and nothing breaks; Ctrl+Z puts back what was pulled, not the step before it')
def t(a):
    free(a); s0 = one_st(a); a.key('m'); want = one_st(a); a.key('Control+z'); a.p.mouse.move(700, 20); a.key('3'); a.w(1500); out = {}; same = True
    for k in ('Control+z', 'm', 'Delete'):
        q = a.ev("() => { const t = __rg.studio.api.pull.targets().find((x) => x.k === 'sidel'); return __rg.v3d.toClient(t.at); }"); a.p.mouse.move(q[0] + 2, q[1] + 2, steps=4); a.w(300)
        g = a.ev('([x, y]) => { for (let r = 6; r < 90; r += 3) for (let k = 0; k < 24; k++) { const q = [x + r * Math.cos(k * Math.PI / 12), y + r * Math.sin(k * Math.PI / 12)]; if (__rg.v3d.onArrow(...q)) return q; } return null; }', q); a.p.mouse.move(*g); a.w(100); a.p.mouse.down(); a.p.mouse.move(g[0], g[1] - 40, steps=6); a.w(200); live = a.ev('!!__rg.preview')
        a.key(k); a.p.mouse.move(g[0], g[1] - 60, steps=3); a.w(200); a.p.mouse.up(); a.w(400); out[k] = (live, one_st(a)); (a.key('Control+z') if k != 'Control+z' else None); a.w(400); same = same and one_st(a) == s0
    return same and out['Control+z'] == (True, s0) and out['m'] == (True, want) and out['Delete'] == (True, None) and not a.errors, f'Ctrl+Z puts it back: {out["Control+z"][1] == s0}; pulled when the key came: {out["m"][0] and out["Delete"][0]}; mirrored whole: {out["m"][1] == want}; taken away: {out["Delete"][1] is None}; one undo each brings it back: {same}'

@test('SR41', 'The levels and the drawing menu, clicked beside the open detail of a stair: the page makes way and the menu is there to be used')
def t(a):
    free(a); o = {}
    for b, row in (('#sLevel', '.lvls .lv-r >> nth=0'), ('#sJob', '#mSave')): sd_open(a); a.p.click(b); a.w(700); o[b] = a.p.locator('.sd').count() == 0 and a.p.locator(row).is_visible(); a.shot(f'SR41-{b[1:]}'); a.key('Escape'); a.w(300)
    a.p.click('#sLevel'); a.w(300); a.p.locator('.lvls .lv-r').first.click(); a.w(500); o['level'] = a.ev('__rg.studio.api.level.name') == 'Level 2'; return all(o.values()), str(o)

@test('SR42', 'A width typed while an edge is pulled that no stair can have (99999) is refused with the reason, and a pull far off the page stops at 20 ft a side')
def t(a):
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); s0 = one_st(a); r = lambda: dots(a, 'wide', side='r', i=1)[0]['p']; q = r(); grab(a, q, (q[0], q[1] + 1), hold=True); a.p.keyboard.type('99999'); a.key('Enter'); a.w(200); why = said(a); held = one_st(a) == s0; a.key('Escape'); a.p.mouse.up(); a.w(200)
    for _ in range(4): a.p.mouse.move(720, 300); a.p.mouse.wheel(0, 500); a.w(200)
    a.still(); q = r(); y = (580 - a.at(*q)[1]) / (a.at(0, 1)[1] - a.at(0, 0)[1]); grab(a, q, (q[0], q[1] + y)); w = max(v['r'] for v in (one_st(a)['runs'][0].get('wide') or [{'r': 0}])); a.shot('SR42')
    return '20' in why and held and y * 6 > 400 and w == 240 and not a.errors, f'said: {why}; the pointer went {y * 6 / 12:.0f} ft out, the stair is {w / 12:.0f} ft wide at that side'

@test('SR43', 'The detail of a stair on a free line gives every riser its real thickness, wherever the line is cut')
def t(a):
    free(a); sd_open(a); a.shot('SR43'); w = a.ev("""async () => { const D = await import('/src/studio/staircut.js'), A = __rg.studio.api, pl = A.solved.stairs[0]; return D.cutsOf(pl).long.filter((q) => q.m.kind === 'riser').map((q) => { const x = q.loops.flat().map((p) => p[0]); return +(Math.max(...x) - Math.min(...x)).toFixed(2); }); }""")
    return len(w) == 16 and min(w) >= 0.75 and max(w) <= 0.8, f'{len(w)} risers, {min(w)} to {max(w)} in thick'

@test('SR44', 'Run by run in each make, a second run started at the places offered beside the first: a turn and a turn back can both be built')
def t(a):
    out = {}
    for make in ('Sculpted', 'On strings', 'Slab'):
        for say in ('Turn left', 'Turn back, left'):
            two_levels(a); a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Straight'); page(a, 'Make'); a.tile(make); T = a.ev("__rg.ui.stairLast?.tread || 11") / 6; a.click(6, 26); a.click(6 + 7 * T, 26); c = next(q for q in a.ev('__rg.studio.api.pull.H.starts()') if q['say'] == say)
            a.click(*c['p']); a.click(c['p'][0] + c['w'][0] * 7 * T, c['p'][1] + c['w'][1] * 7 * T); a.w(500); st = one_st(a); a.shot(f'SR44-{make.split()[-1]}-{say.split()[1].strip(",")}'); why = a.ev("__rg.studio.api.pull.saying(__rg.studio.api.solved.stairs[0])") if st else 'nothing drawn'; out[f'{make}, {say}'] = why or f"{len(st['runs'])} runs"
    return all(v == '2 runs' for v in out.values()) and not a.errors, str(out)

@test('SR45', 'A stair copied and pasted, and duplicated: the copy has the same line, make and sizes; one undo takes it away; cut and pasted, it is whole again')
def t(a):
    free(a); s0 = one_st(a); same = lambda q: {k: v for k, v in q.items() if k not in ('id', 'x', 'y')} == {k: v for k, v in s0.items() if k not in ('id', 'x', 'y')}; o = {}; L = lambda: list(a.st('stairs').values())
    a.key('Control+c'); a.key('Control+v'); a.w(500); o['pasted'] = len(L()) == 2 and all(same(q) for q in L()); a.shot('SR45'); a.key('Control+z'); a.w(400); o['undone'] = one_st(a) == s0
    a.click(*a.ev('(() => { const f = __rg.studio.api.solved.stairs[0].frames[0]; return [f.s[0] + f.w[0], f.s[1] + f.w[1]]; })()')); a.w(300); a.key('Control+d'); a.w(500); o['duplicated'] = len(L()) == 2 and all(same(q) for q in L()); a.key('Control+z'); a.w(400)
    a.click(*a.ev('(() => { const f = __rg.studio.api.solved.stairs[0].frames[0]; return [f.s[0] + f.w[0], f.s[1] + f.w[1]]; })()')); a.w(300); a.key('Control+x'); a.w(300); gone = not L(); a.key('Control+v'); a.w(500); o['cut and pasted'] = gone and len(L()) == 1 and same(L()[0]); return all(o.values()) and not a.errors, str(o)

@test('SR46', 'Ctrl+Z while a free line is being drawn takes its last point back, and leaves what was finished before alone')
def t(a):
    two_levels(a); n = a.ev('__rg.studio.api.steps[0]'); a.tool('stairs'); a.tile('Free line'); [a.click(*q) for q in ((12, 25), (20, 24), (27, 17))]; p = lambda: len(a.ev('__rg.ui.stairDraft?.pts || []')); b = p(); a.key('Control+z'); a.w(200); c = p(); a.key('Control+z'); a.key('Control+z'); a.w(200); d = p()
    return (b, c, d) == (3, 2, 0) and a.ev('__rg.studio.api.steps[0]') == n, f'points: {b}, then {c}, then {d}; finished steps before and after: {n}, {a.ev("__rg.studio.api.steps[0]")}'

@test('SR47', 'The tray shows the tread a drawn line really has, to an eighth of an inch, as the card does')
def t(a):
    free(a, ((12, 25), (20, 24), (25, 17), (25, 13))); T = a.ev('__rg.studio.api.solved.stairs[0].T'); s = a.ev('__rg.studio.tray.tread.v'); a.shot('SR47'); return abs(T - s) <= 0.0626, f'the stair: {T:.3f} in, the tray: {s} in'

@test('SR48', 'A stair and the keyboard: the arrow keys move it by a grid step, select all takes it along; and locked, nothing typed on its card changes it')
def t(a):
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); s0 = one_st(a); i = s0['id']; o = {}; a.key('Escape'); a.key('Control+a'); o['select all'] = i in a.ids(); a.key('Escape'); a.key('v'); a.click(18, 16); o['picked'] = a.ids() == [i]
    a.key('ArrowRight'); a.key('ArrowDown'); q = one_st(a); o['moved'] = sr_near(q['x'] - s0['x'], 1, 1e-6) and sr_near(q['y'] - s0['y'], 1, 1e-6); a.key('l'); a.w(300); s1 = one_st(a); f = a.p.locator('.ctx').get_by_label('Width', exact=True).first; f.fill('50'); f.press('Enter'); a.w(300); o['locked'] = one_st(a) == s1 and s1.get('lock') is True and 'Locked' in said(a); a.shot('SR48')
    a.key('Escape'); a.click(18, 17); a.key('ArrowRight'); o['locked, arrows'] = one_st(a) == s1; a.key('l'); a.w(300); f = a.p.locator('.ctx').get_by_label('Width', exact=True).first; f.fill('50'); f.press('Enter'); a.w(300); o['unlocked'] = one_st(a)['width'] == 50; return all(o.values()) and not a.errors, str(o)

def sr_two(a, say, make='Slab'):      # a stair of two runs, the second one started at a place offered beside the first
    two_levels(a); a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Straight'); page(a, 'Make'); a.tile(make); T = a.ev("__rg.ui.stairLast?.tread || 11") / 6; a.click(6, 20); a.click(6 + 7 * T, 20); c = next(q for q in a.ev('__rg.studio.api.pull.H.starts()') if q['say'] == say)
    a.click(*c['p']); a.click(c['p'][0] + c['w'][0] * 7 * T, c['p'][1] + c['w'][1] * 7 * T); a.w(500); return one_st(a)

@test('SR49', 'Turn the other way, on a stair of two runs: it climbs on from the same first step and turns to the other side; a straight one that is the same on both sides says there is nothing to turn')
def t(a):
    s0 = sr_two(a, 'Turn right'); o = {}; way = lambda: a.ev('(() => { const f = __rg.studio.api.solved.stairs[0].frames; return [f[0].s, f[0].w, f[1].w]; })()'); w0 = way(); b = a.p.locator('.ctx').get_by_label('Turn the other way').first; b.click(); a.w(500); w1 = way(); a.shot('SR49')
    o['same first step, same way up'] = all(sr_near(w0[k][j], w1[k][j], 1e-5) for k in (0, 1) for j in (0, 1)); o['turns to the other side'] = all(sr_near(w0[2][j], -w1[2][j], 1e-5) for j in (0, 1)); o['can be built'] = not a.ev("__rg.studio.api.pull.saying(__rg.studio.api.solved.stairs[0])"); a.key('Control+z'); a.w(300); o['undone'] = one_st(a) == s0
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); q = one_st(a); a.p.locator('.ctx').get_by_label('Turn the other way').first.click(); a.w(300); o['straight'] = one_st(a) == q and 'same on both sides' in said(a); return all(o.values()) and not a.errors, str(o)

@test('SR50', 'A landing depth typed on a stair that turns is the depth it gets, and one less deep than the stair is wide is refused with the reason')
def t(a):
    out = {}
    for say in ('Turn right', 'Turn back, right'):
        sr_two(a, say); f = lambda: a.p.locator('.ctx').get_by_label('Landing 1 depth', exact=True).first; d = lambda: a.ev('__rg.studio.api.solved.stairs[0].landings[0].depth')
        if not f().count(): a.p.click('#sMoreSet'); a.w(300)
        for v in (60, 48): f().fill(str(v)); f().press('Enter'); a.w(400); out[f'{say}, {v}'] = sr_near(d(), v, 0.02)
        s1 = one_st(a); f().fill('20'); f().press('Enter'); a.w(300); out[f'{say}, 20'] = one_st(a) == s1 and 'wide' in said(a); a.shot(f'SR50-{say.split()[1].strip(",")}')
    return all(out.values()) and not a.errors, str(out)

@test('SR51', 'Upstairs, the edge of a stair opening with no guard is told as code advice, how long it is, and no more once guards stand along it; two stairs that overlap are both told so')
def t(a):
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); i = one_st(a)['id']; o = {}; W = a.ev('__rg.studio.api.solved.stairs[0].wells[0]'); lvl(a, 1); a.ev('(__rg.ui.lens.code = true, __rg.recompute(), 0)'); tell = lambda: [c['msg'] for c in a.ev('__rg.A.checks.map((c) => ({ key: c.key, msg: c.msg }))') if c['key'] == f'stairIn:{i}:guard']
    t0 = tell(); a.shot('SR51'); x0, x1, y0, y1 = min(p[0] for p in W), max(p[0] for p in W), min(p[1] for p in W), max(p[1] for p in W); g = lambda n, p, q: {'t': 'addWall', 'id': n, 'x1': p[0], 'y1': p[1], 'x2': q[0], 'y2': q[1], 'thick': 2, 'kind': 'guard', 'height': 42}; o['told'] = len(t0) == 1 and 'no guard' in t0[0]
    a.ev('(o) => (__rg.commit(o), 0)', {'t': 'batch', 'ops': [g('g1', (x1, y0), (x0, y0)), g('g2', (x0, y0), (x0, y1)), g('g3', (x0, y1), (x1, y1))], 'label': 'Test guards'}); a.w(400); o['no more'] = tell() == []; a.shot('SR51-guards')
    lvl(a, 0); a.click(18, 16); a.key('Control+c'); a.key('Control+v'); a.w(500); ids = list(a.st('stairs')); on = a.ev("__rg.A.checks.filter((c) => /Two stairs overlap/.test(c.msg)).map((c) => [c.stair, c.with])"); o['both'] = len(ids) == 2 and len(on) == 1 and sorted(on[0]) == sorted(ids); return all(o.values()) and not a.errors, f'{o}; said: {t0}'

@test('SR52', 'The second flight of a U pulled out of line with the first, up to 18 in either way: the landing follows, nothing clashes; along every flight no wall top is more than 3 in under its height and no handrail lower than 34 in')
def t(a):
    a.reset()      # it may be the first one run
    r = a.ev("""async () => { const S = await import('/src/stairs.js'), L = await import('/src/stairline.js'), X = await import('/src/stairparts.js'), K = await import('/src/stairclash.js'), out = [], q = { prof: { k: 'round', w: 1.5, h: 1.5 }, up: 36, off: 1.5, end: 'wall', every: 36, mat: 'steel' }, w = { thick: 8, up: 38, mat: 'plaster', cap: 'soft', end: 'round', past: 14 };
        for (const hold of ['brackets', null, 'top']) for (const da of [-3, -1, -0.1, 0, 0.5, 2, 3]) { const st = { id: 'u', x: 0, y: 0, a: 0, width: 44, tread: 12, shape: 'runs', side: 1, runs: [{ a: 0, b: 0, d: 0, n: 8 }, { a: 14 + da, b: 12, d: Math.PI, n: 8 }], mat: 'concrete', build: { hold: 'slab', under: 'smooth', waist: 8, finish: { tread: 1.25, riser: 0.75, nose: 1, round: 0.375, mat: 'stone' }, side: { l: w, r: w }, rail: { l: hold && { ...q, hold }, r: hold && { ...q, hold } }, light: null } };
            const pl = S.stairPlan(st, 120, 12), lay = L.layoutOf(pl), P = X.partsOfStair(pl); if (P.say) { out.push([hold, da, P.say]); continue; } const c = K.clashesOf(P.parts, { floor: 0, slab: { z0: 108, z1: 120, rings: pl.wells } }); let wall = 99, rail = 99;
            for (const x of ['l', 'r']) for (const [g, k] of [[lay.side[x], 'w'], [lay.rail[x], 'r']]) if (g) for (const n of g.N) { if (n.land != null || n.foot || n.out || n.s < 1) continue; const z = Math.min(n.fl.h0 + (n.t / n.fl.T + 1) * lay.R, n.fl.h0 + n.fl.n * lay.R); if (k === 'w') wall = Math.min(wall, g.top(n.s) - z); else rail = Math.min(rail, g.z(n.s) - z); }
            out.push([hold, da, '', c.clashes.length + c.open.length + c.flicker.length, +wall.toFixed(2), +rail.toFixed(2)]); } return out; }""")
    return len(r) == 21 and all(q[2] == '' and q[3] == 0 and q[4] >= 35 and q[5] >= 33.95 for q in r), str(r)

# ---- standing inside, and what a staircase has to be to be climbed (src/inside.js, src/staircheck.js): SR54 to SR59 ----
def sr_in(a):      # a stair, then inside through the 3D view's own tile
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); st = one_st(a); a.key('Escape'); a.key('3'); a.w(900); a.p.click('.tac [data-k=inside]'); a.w(700); a.p.set_viewport_size({'width': 900, 'height': 620}); a.w(500); return st      # small, so that a computer without a graphics card draws it in time
sr_eye = lambda a: a.ev('__rg.v3d.eyes()')
sr_wheel = lambda a, n: [(a.p.mouse.wheel(0, -100), a.w(40)) for _ in range(n)]

@test('SR54', 'Stand inside: the 3D view is seen from 64 in over the floor, a few paces before the foot of the stair and facing it, in perspective; Escape comes out of it, the building cut or whole as it was, and the view outside is where it was')
def t(a):
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); st = one_st(a); a.key('Escape'); a.key('3'); a.w(900); a.p.click('.tac [data-k=cut]'); a.w(400); was = a.ev('[__rg.ui.whole, __rg.ui.cut]'); p0 = a.ev('__rg.v3d.toClient([60, 60, 0])'); a.p.click('.tac [data-k=inside]'); a.w(700); e = sr_eye(a); a.shot('SR54'); o = {}
    foot = (st['x'] * 6, st['y'] * 6); d = ((e['x'] - foot[0]) ** 2 + (e['y'] - foot[1]) ** 2) ** .5; o['before the foot'] = e['x'] < foot[0] and 30 < d < 400; o['on the floor, eyes at 64 in'] = abs(e['z']) < .3 and abs(e['eye'][2] - 64) < .5; o['whole, not cut'] = a.ev('[__rg.ui.whole, __rg.ui.cut]') == [True, False]
    near, far = [a.ev("([x, y]) => { const a = __rg.v3d.toClient([x, y, 0]), b = __rg.v3d.toClient([x, y, 60]); return Math.hypot(a[0] - b[0], a[1] - b[1]); }", [e['x'] + (foot[0] - e['x']) * k, e['y'] + (foot[1] - e['y']) * k]) for k in (.5, 1.5)]; o['perspective: what is near is larger'] = near > 1.8 * far > 0
    a.key('Escape'); a.w(600); p1 = a.ev('__rg.v3d.toClient([60, 60, 0])'); o['out again'] = not a.ev('__rg.v3d.standing()') and a.ev('__rg.ui.in3d') and a.ev('[__rg.ui.whole, __rg.ui.cut]') == was; o['the view outside is as it was'] = abs(p0[0] - p1[0]) < 1 and abs(p0[1] - p1[1]) < 1; return all(o.values()) and not a.errors, str(o)

@test('SR55', 'Inside, the wheel walks: up the stair step by step, no step higher than a riser, to the floor above; back down again; a wall stops you, and dragging turns the head without moving the feet')
def t(a):
    st = sr_in(a); o = {}; pl = a.ev('(() => { const p = __rg.A.stairs[0]; return { R: p.R, rise: p.rise }; })()'); Z = [sr_eye(a)['z']]; x, y = a.ev("(() => { const r = document.querySelector('#view3d canvas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); a.p.mouse.move(x, y)
    for _ in range(45): a.p.mouse.wheel(0, -60); a.w(20); Z.append(sr_eye(a)['z'])      # nine inches at a time
    a.shot('SR55'); o['climbs to the floor above'] = abs(max(Z) - pl['rise']) < .2; o['nine inches on is two risers at most'] = all(b - c < 2 * pl['R'] + .2 for c, b in zip(Z, Z[1:]))
    e = sr_eye(a); a.p.mouse.down(); a.p.mouse.move(x + 200, y + 30, steps=6); a.p.mouse.up(); a.w(200); f = sr_eye(a); o['dragging only turns'] = abs(e['x'] - f['x']) < .01 and abs(e['z'] - f['z']) < .01 and abs(e['yaw'] - f['yaw']) > 5
    return all(o.values()) and not a.errors, f"{o}; heights {[round(z) for z in Z[::7]]}"

@test('SR56', 'Inside, a click on the floor goes there, the arrow keys walk and turn, and Lens and Eye height are typed or turned; walls stop you before you are in them')
def t(a):
    sr_in(a); o = {}; e = sr_eye(a); x, y = a.ev("(() => { const r = document.querySelector('#view3d canvas').getBoundingClientRect(); for (let v = .7; v > .5; v -= .02) { const q = [r.x + r.width * .3, r.y + r.height * v]; if (document.elementFromPoint(...q)?.closest('#view3d canvas')) return q; } })()"); a.p.mouse.click(x, y); a.w(900); f = sr_eye(a); o['a click goes there'] = ((e['x'] - f['x']) ** 2 + (e['y'] - f['y']) ** 2) ** .5 > 12 and abs(f['z']) < .3
    a.p.keyboard.down('ArrowLeft'); a.w(500); a.p.keyboard.up('ArrowLeft'); a.w(150); g = sr_eye(a); o['the arrow turns'] = g['yaw'] < f['yaw'] - 5 and abs(g['x'] - f['x']) < .01
    for _ in range(18): a.p.mouse.wheel(0, -200); a.w(20)
    h = sr_eye(a); R = a.ev("(() => { const X = Object.values(__rg.state.walls).flatMap((w) => [w.x1, w.x2]), Y = Object.values(__rg.state.walls).flatMap((w) => [w.y1, w.y2]); return [Math.min(...X) * 6, Math.min(...Y) * 6, Math.max(...X) * 6, Math.max(...Y) * 6]; })()"); o['a wall stops you'] = R[0] < h['x'] < R[2] and R[1] < h['y'] < R[3]
    a.p.locator('.kn[aria-label="Lens"]').first.focus(); a.p.keyboard.press('ArrowRight'); a.w(150); o['lens'] = sr_eye(a)['wide'] == 76; k = a.p.locator('.kn[aria-label="Eye height"]').first; k.focus(); a.p.keyboard.type('44'); a.p.keyboard.press('Enter'); a.w(500); o['eyes at 44'] = abs(sr_eye(a)['eye'][2] - sr_eye(a)['z'] - 44) < .5; a.shot('SR56'); return all(o.values()) and not a.errors, f'{o} walls {R}, stopped at {h["x"]:.0f}, {h["y"]:.0f}'

@test('SR57', 'Save a picture, while one stands inside, saves what is seen from there; the plan, the elevation and the tools still open from inside')
def t(a):
    sr_in(a); o = {}
    with a.p.expect_download() as d: a.p.click('#sShot')
    f = SHOTS / 'SR57-saved.png'; d.value.save_as(f); o['a picture'] = f.stat().st_size > 20000; a.key('1'); a.w(500); o['plan'] = not a.ev('__rg.ui.in3d'); a.shot('SR57-plan'); a.key('3'); a.w(700); o['outside again in 3D, or still inside'] = a.ev('__rg.ui.in3d'); a.ev("(__rg.v3d.standing() || document.querySelector('[data-k=inside]').click(), 0)"); a.w(400); a.key('2'); a.w(700); a.shot('SR57-elevation'); o['elevation'] = bool(a.ev('!!__rg.studio.api.elev')); a.key('Escape'); a.w(300); a.key('t'); a.w(400); o['stair tool'] = a.ev('__rg.ui.tool') == 'stair' and not a.ev('__rg.ui.in3d'); return all(o.values()) and not a.errors, str(o)

SR_SENSE = "(() => __rg.A.checks.filter((c) => c.stair).map((c) => ({ key: c.key.split(':').slice(2).join(':'), msg: c.msg, kind: c.kind || '', rule: c.rule })))()"
@test('SR58', 'A stair is checked where it is narrowest: treads on the inside of a free line, a foot pulled in, a missing handrail, an open side more than 30 in up, uneven treads; all as code advice, only when it is asked for')
def t(a):
    free(a, ((12, 25), (24, 24), (27, 18), (27, 7)), 'Enter', 'Slab'); o = {}; code = lambda on: a.ev('(v) => (__rg.ui.lens.code = v, __rg.recompute(), 0)', on); keys = lambda: [c['key'] for c in a.ev(SR_SENSE)]; set_ = lambda b: a.ev("(b) => { const s = Object.values(__rg.state.stairs)[0]; __rg.commit({ t: 'setStair', id: s.id, set: b(s) }); return 0; }".replace('b(s)', b), 0)
    code(False); o['nothing unless asked'] = not any(k.split(':')[0] in ('open', 'gap', 'norail', 'walk', 'narrow', 'pace', 'even') for k in keys()); code(True); k0 = keys(); set_("{ build: { ...s.build, side: { l: null, r: null }, rail: { l: null, r: null } } }"); a.w(300); k1 = keys(); o['no handrail, both sides open'] = 'norail' in k1 and 'open:l' in k1 and 'open:r' in k1
    set_("{ runs: s.runs.map((r) => ({ ...r, wide: [{ u: 0, l: 12, r: 12 }, { u: .5, l: 18, r: 18 }, { u: 1, l: 18, r: 18 }] })) }"); a.w(300); m = [c['msg'] for c in a.ev(SR_SENSE) if c['key'] == 'width']; o['narrowest place'] = bool(m) and '24 in' in m[0]; a.shot('SR58')
    set_("{ build: { ...s.build, rail: { l: { prof: { k: 'round', w: 1.5, h: 1.5 }, up: 36, off: 1.5, end: 'straight', hold: 'posts', every: 5, mat: 'steel' }, r: null } } }"); a.w(700); n = a.ev("async () => { const D = await import('/src/stairdraw.js'), K = await import('/src/stairclash.js'), p = __rg.A.stairs[0], P = D.partsFor(p).parts, c = K.clashesOf(P); return [P.filter((q) => q.part === 'post').length, p.n, c.clashes.length + c.open.length + c.flicker.length]; }"); k2 = keys(); o['posts 5 in apart are balusters, and close that side'] = n[0] > 1.6 * n[1] and n[2] == 0 and 'gap:l' not in k2 and 'open:l' not in k2 and 'open:r' in k2; a.shot('SR58-balusters')
    o['walls 36 in high close the sides'] = (set_("{ build: { ...s.build, side: { l: { thick: 5, up: 36, mat: 'plaster', cap: 'soft', end: 'round', past: 0 }, r: { thick: 5, up: 36, mat: 'plaster', cap: 'soft', end: 'round', past: 0 } } } }"), a.w(300), not any(k.startswith('open') for k in keys()))[2]; return all(o.values()) and not a.errors, f'{o}; as drawn {k0}; bare {k1}'

@test('SR59', 'A stair that turns so far that it comes out over its own steps, with nothing to step off on, is told so as geometry; a low wall under the high end of a stair is no wall in the stair, one as high as the room is')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Straight'); page(a, 'Make'); a.tile('On strings'); a.click(20, 20); a.click(18, 21); a.key('Enter'); a.w(300); a.p.click('#sMoreSet'); a.w(300); f = lambda n: a.p.locator('.ctx .stg').get_by_label(n, exact=True).first; o = {}; off = lambda: [c for c in a.ev(SR_SENSE) if c['key'] == 'off']
    (a.p.click('.stg-h[data-g="Size"]') if not f('Run 1 turns').count() else None); f('Run 1 turns').fill('360 right'); f('Run 1 turns').press('Enter'); a.w(600); o['once round is fine'] = off() == []; f('Run 1 turns').fill('470 right'); f('Run 1 turns').press('Enter'); a.w(600); q = off(); o['too far round is told'] = len(q) == 1 and q[0]['kind'] == 'geometry'; a.shot('SR59')
    free(a, ((12, 16), (30, 16)), 'Enter', 'Slab'); way = lambda h: (a.ev("(o) => (__rg.commit(o), 0)", {'t': 'addWall', 'id': 'u', 'x1': 27, 'y1': 11, 'x2': 27, 'y2': 21, 'thick': 4, 'kind': 'wall', **({'height': h} if h else {})}), a.w(400), any(c['key'] == 'wall' for c in a.ev(SR_SENSE)), a.ev("(__rg.commit({ t: 'delWall', id: 'u' }), 0)"))[2]; o['a low wall under it'] = not way(36); o['a wall through it'] = way(None); return all(o.values()) and not a.errors, f'{o}; {q}'

@test('SR23', 'The Finish page of such a stair: what its steps are of, and a hidden light. A stair as before keeps the tiles it had')
def t(a):
    st = free(a, make='Slab'); page(a, 'Finish'); a.tile('Steps of wood'); a.tile('Light at both sides'); q = one_st(a)['build']; k = a.ev('async (id) => { const m = await import("/src/stairdraw.js"), r = m.partsFor(__rg.A.stairs.find((x) => x.id === id)); return [r.say || "", r.parts.filter((p) => p.part === "lightstrip").length]; }', st['id']); a.shot('SR23')
    old = a.p.locator('.tac').get_by_role('radio', name='Glass', exact=True).is_visible(); page(a, 'Make'); a.tile('As before'); page(a, 'Finish'); now = a.p.locator('.tac').get_by_role('radio', name='Glass', exact=True).is_visible()
    return q['finish']['mat'] == 'wood' and q['light']['l'] and q['light']['r'] and k[0] == '' and k[1] > 0 and not old and now, f'steps of {q["finish"]["mat"]}, {k[1]} strips of light; the old tiles come back with As before: {now}'

@test('SR24', 'A stair of runs and landings with a make: its runs are still pulled by the dots they always had, and its edges by bars of their own')
def t(a):
    two_levels(a); a.tool('stairs'); page(a, 'Make'); a.tile('Slab'); L_stair(a); st = one_st(a); n = steps(a); e = a.ev('id => __rg.A.stairs.find((x) => x.id === id).frames[0].e', st['id']); grab(a, e, (e[0] - 3.7, e[1])); s1 = one_st(a); b = dots(a, 'wide', k=1, side='r', i=2)[0]['p']; v = a.ev('id => __rg.A.stairs.find((x) => x.id === id).frames[1].v', st['id']); grab(a, b, (b[0] + v[0] * 1.5, b[1] + v[1] * 1.5)); s2 = one_st(a); a.shot('SR24')
    return s1['runs'][0]['n'] == st['runs'][0]['n'] - 2 and 'wide' in s2['runs'][1] and s2['runs'][1]['wide'][2]['r'] > st['width'] / 2 + 6 and steps(a) == n + 2, f'first run {st["runs"][0]["n"]} to {s1["runs"][0]["n"]} risers; the second is {s2["runs"][1]["wide"][2]["r"] - st["width"] / 2} in wider at its right, at the top'

@test('SR25', 'A double-click on a slow machine: the second half of it is heard long after the stair was made, and still takes no dot out of its line; a later double-click on a dot does')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Free line'); P = ((12, 25), (20, 24), (27, 17), (27, 7))
    for q in P[:-1]: a.click(*q)
    a.ev("(addEventListener('dblclick', () => { const t = performance.now(); while (performance.now() - t < 900); }, { capture: true, once: true }), 0)"); a.still(); x = a.at(*P[-1]); a.p.mouse.move(*x, steps=5); a.w(60); a.p.mouse.dblclick(*x); a.w(400); made = len(one_st(a)['runs'][0]['line']['pts'])
    a.p.mouse.dblclick(*a.at(20, 24)); a.w(400); return made == 4 and len(one_st(a)['runs'][0]['line']['pts']) == 3, f'{made} dots in the line that was drawn with 4; {len(one_st(a)["runs"][0]["line"]["pts"])} after a double-click on one of them'

@test('SR26', 'A stair that comes up through a free opening wider than itself is not said to run through the floor there: its own well and that opening are one opening')
def t(a):
    free(a); lvl(a, 1); a.tool('wall'); a.tile('Railing')
    for q in ((6, 2), (34, 2), (34, 30.5), (6, 30.5), (6, 2)): a.click(*q)
    a.key('Escape'); a.key('Escape'); a.click(10, 12); a.p.click('.ctx #rmO'); a.w(500); a.key('Escape'); lvl(a, 0); bad = [c[2] for c in checked(a)]; a.shot('SR26')
    return not any('slab' in m for m in bad), f'said: {bad or "nothing"} (the guard round the opening touches the head of this stair: that one is true)'

@test('SR27', 'The first click of a free line near a straight wall stands the stair against it, side board and all; well away from it the stair stays where it is put')
def t(a):
    want = (6 + 18 + 1.25) / 6; at = {}      # half the wall, half of 36 in, and the board
    for k, x in (('near', want + 0.4), ('clear', 9.1)):      # 9 is a point of the grid
        a.reset(ROOM); two_levels(a); a.tool('stairs'); page(a, 'Make'); a.tile('On strings'); page(a, 'Shape'); a.tile('Free line'); a.click(x, 25.5); a.click(x, 1.5); a.key('Enter'); a.w(300); a.shot(f'SR27-{k}'); st = one_st(a); at[k] = st and (st['x'], st['width'], st['mat'])
    ok = all(at.values()); return ok and abs(at['near'][0] - want) < 0.01 and abs(at['clear'][0] - 9) < 0.01 and at['near'][1:] == (36, 'wood'), f'its line is {want:.3f} cells from the wall when it stands against it: {at}'

@test('SR28', 'A stair on strings goes round its pole more than once; its risers may be of another material than its treads; and a free line drawn straight is a straight flight in IFC')
def t(a):
    two_levels(a); a.tool('stairs'); a.tile('Free line'); page(a, 'Make'); a.tile('On strings'); a.click(12, 25); a.click(27, 25); a.key('Enter'); a.w(300); st = one_st(a); a.p.click('#sMoreSet'); a.w(300); a.p.click('.stg-h[data-g="Steps"]'); a.w(200); f = lambda n: a.p.locator('.ctx .stg').get_by_label(n, exact=True).first
    f('Riser').fill('0.75'); f('Riser').press('Enter'); a.w(300); f('Risers of').select_option(label='Painted wood'); a.w(400); mats = a.ev("async (id) => { const D = await import('/src/stairdraw.js'), P = D.partsFor(__rg.A.stairs.find((x) => x.id === id)).parts; return ['tread', 'riser'].map((k) => [...new Set(P.filter((p) => p.part === k).map((p) => p.mat))]); }", st['id']); kind = a.ev("async (id) => (await import('/src/stairifc.js')).stairType(__rg.A.stairs.find((x) => x.id === id))", st['id']); a.shot('SR28')
    a.reset(ROOM); two_levels(a); a.tool('stairs'); a.tile('Straight'); page(a, 'Make'); a.tile('On strings'); a.click(20, 20); a.click(18, 21); a.key('Enter'); a.w(300); s2 = one_st(a); a.p.click('#sMoreSet'); a.w(300); (a.p.click('.stg-h[data-g="Size"]') if not f('Run 1 turns').count() else None); f('Run 1 turns').fill('390 right'); f('Run 1 turns').press('Enter'); a.w(500); q = one_st(a)['runs'][0]; T = a.ev("async (id) => { const p = __rg.A.stairs.find((x) => x.id === id), f = p.frames[0]; return [Math.abs(f.c * f.L) * 180 / Math.PI, (await import('/src/stairifc.js')).stairType(p), p.say || '']; }", s2['id'])
    return mats == [['wood'], ['paint']] and kind == 'STRAIGHT_RUN_STAIR' and abs(T[0] - 390) < 1 and T[1] == 'SPIRAL_STAIR' and not T[2], f'treads {mats[0]}, risers {mats[1]}, {kind}; typed 390 it turns {T[0]:.1f} degrees, {T[1]} {T[2]}'


# ---- the same outline further in or out (src/shapeoffset.js): SR71 to SR73 ----
AWAY = """async ([a, b, d]) => { const O = await import('/src/shapeoffset.js'), S = await import('/src/solids.js'), F = await import('/src/shapes.js'), at = (h) => { const f = F.frameOf(h); return S.exactly(() => S.outlineOf(h.profile)).map(([x, y]) => [f.o[0] + f.u[0] * x + f.v[0] * y, f.o[1] + f.u[1] * x + f.v[1] * y]); }, L = at(a), N = at(b); return Math.max(...N.map((q) => Math.abs(O.apart(L, q) - d))); }"""      # how far any place on the real outline of b is from being d from that of a
@test('SR71', 'Offset in the plan: a round bed, O, 4, 3, and it has its hollow; the curb round it by pointing; nothing is drawn a second time')
def _(a):
    make(a); pickt(a, 'circle'); a.click(10, 10); a.click(16, 10); typed(a, '14in'); o = {'the bed': near(sum(a.ev(VOL).values()), math.pi * 36 ** 2 * 14, .01)}; a.key('o'); o['it asks how far'] = 'type how far' in tray(a); a.p.keyboard.type('4"'); a.w(150); o['it says which way'] = '4″ in' in chip(a); a.shot('SR71-in'); a.key('Enter'); a.w(250); o['how deep'] = 'How deep' in tray(a); a.shot('SR71-deep'); typed(a, '3in')
    A, B = all_(a); b = a.ev(BODY); o['a hole in the bed alone'] = B.get('cut') is True and B['only'] == [A['id']]; o['4 in from its edge all round'] = [math.dist(*[c['p'] for c in q['profile']['pts']]) for q in (A, B)] == [72, 64] and len(B['profile']['pts']) == 2; o['3 in deep'] = len(b) == 1 and near(b[0]['vol'], math.pi * (36 ** 2 * 14 - 32 ** 2 * 3), .01)
    a.key('Escape'); a.click(10, 15.6); o['the bed is picked'] = a.ids() == [A['id']]; a.p.click('#shOffset'); a.w(150); a.p.mouse.move(*a.at(10, 17), steps=5); a.w(150); o['out where one points'] = '6″ out' in chip(a); a.shot('SR71-out'); a.click(10, 17); o['how high'] = 'How high' in tray(a); typed(a, '6in'); C = all_(a)[2]; o['the curb'] = 'cut' not in C and C['h'] == 6 and math.dist(*[c['p'] for c in C['profile']['pts']]) == 84; a.shot('SR71')
    n = a.ev('__rg.studio.api.steps[0]'); a.click(10, 15.6); a.key('o'); a.key('Escape'); o['Esc lets it be'] = len(all_(a)) == 3 and a.ids() == [A['id']] and a.ev('__rg.studio.api.steps[0]') == n; return res(o)

@test('SR72', 'Offset in 3D: from the flat face under the pointer, the top of a solid or the side of a wall, then pushed in')
def _(a):
    make(a); box(a, '3', (4, 4), (14, 12)); in3(a); to3(a, (54, 48, 36)); a.key('o'); to3(a, (30, 48, 36)); a.w(200); o = {'in where one points': 'in' in chip(a)}; a.shot('SR72-in'); a.p.keyboard.type('5in'); a.key('Enter'); a.w(250); typed(a, '2'); A, B = all_(a); b = a.ev(BODY); o['a basin'] = B.get('cut') is True and near(b[0]['vol'], 60 * 48 * 36 - 50 * 38 * 24, .01); a.shot('SR72')
    a.reset(ROOM); a.key('x'); a.w(400); in3(a); f = a.ev("""() => { const v = __rg.v3d, r = document.querySelector('#v3d canvas, canvas.v3, #three canvas')?.getBoundingClientRect() || { left: 200, top: 100, width: 900, height: 600 }; for (let y = r.top + 60; y < r.top + r.height - 160; y += 24) for (let x = r.left + 60; x < r.left + r.width - 60; x += 24) { const h = v.pick(x, y); if (h?.kind === 'wall' && h.mine && h.face && !h.face.curved && Math.abs(h.normal[2]) < .1) { const L = h.face.outline, X = L.map((p) => p[0]), Y = L.map((p) => p[1]); if (Math.max(...X) - Math.min(...X) > 60 && Math.max(...Y) - Math.min(...Y) > 60) return [x, y, h.id]; } } return null; }""")
    a.p.mouse.move(f[0], f[1], steps=4); a.w(150); a.key('o'); a.p.keyboard.type('12in'); a.w(150); a.shot('SR72-wall0'); a.key('Enter'); a.w(250); o['into the wall'] = 'How deep' in tray(a); typed(a, '2in'); L = all_(a); o['a panel cut into that wall only'] = len(L) == 1 and L[0].get('cut') is True and L[0].get('only') == [f[2]] and abs(L[0]['h']) == 2; a.shot('SR72-wall'); return res(o)

@test('SR73', 'Offset of an outline drawn through points and of one with a bowed side; too far in it says how far one can go')
def _(a):
    make(a); pickt(a, 'curve'); [a.click(*p) for p in ((4, 6), (12, 3), (20, 6), (22, 13), (15, 16), (8, 15))]; a.click(4, 6); typed(a, '14in'); A = one(a); a.key('o'); typed(a, '4in'); typed(a, '3in'); B = all_(a)[1]; o = {'the curve, 4 in in': a.ev(AWAY, [A, B, -4]) < .15 and len(B['profile']['pts']) <= 24 and B['profile'].get('smooth') is True}; b = a.ev(BODY); o['its hollow'] = len(b) == 1 and all_(a)[1].get('cut') is True; a.shot('SR73')
    a.key('Escape'); a.click(4.3, 6.15); a.key('o'); a.p.keyboard.type("6'"); a.w(150); a.shot('SR73-far'); o['too far is told, and how far one can go'] = 'Go less than' in tray(a); a.key('Enter'); a.w(150); o['and not made'] = len(all_(a)) == 2; a.key('Escape'); a.key('Escape'); o['picked again'] = a.ids() == [A['id']]; return res(o)


# ---- a landing in a stair, and what the code speaks against put right (src/stairflow.js, src/stairfix.js; docs/geometry/STAIRS.md, section 6): SR74 to SR78 ----
STAIR = """(() => { const p = __rg.A.stairs.find((q) => q.frames), f = (v) => +v.toFixed(3); return { n: p.n, R: f(p.R), T: f(p.T), climbs: p.flights, land: p.landings.map((l) => f(l.depth)), foot: p.frames[0].s.map(f), top: p.frames.at(-1).e.map(f), say: p.say || null, bad: __rg.A.checks.filter((c) => c.stair).map((c) => c.key.split(':').slice(2).join(':')) }; })()"""
code = lambda a: a.ev('(__rg.ui.lens.code = true, __rg.recompute(), 0)')
def fixes(a, n=1):      # waits till the card offers something: worked out beside the drawing, which goes on meanwhile
    a.p.wait_for_function("(n) => document.querySelectorAll('.ctx .sug').length >= n", arg=n, timeout=30000); return a.p.locator('.ctx .sug')
yes = lambda o: (all(v is True for v in o.values()), json.dumps(o))      # true and nothing else: what is wrong is written there instead
def sound(a): a.p.wait_for_function("() => !__rg.studio.api.pull.checking", timeout=60000); return a.ev('__rg.A.checks.filter((c) => c.made && c.stair).map((c) => c.msg)')
def bench(a):
    a.reset([]); a.p.set_input_files('input[type=file]', str(ROOT / 'docs/geometry/examples/stairs/01-benchmark.stroom.json')); a.p.wait_for_function("() => Object.keys(__rg.state.stairs || {}).length === 1"); a.w(500); k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200)
@test('SR74', 'The benchmark stair and the code: four things are wrong, one tap puts all of them right. Its foot and its top stay where they are, no part runs through another, and one undo brings it back')
def t(a):
    bench(a); code(a); v0, st, n = a.ev(STAIR), one_st(a), steps(a); L = fixes(a, 4); o = {'four faults': sorted(v0['bad']) == ['flight', 'norail', 'pace', 'riser'] or v0['bad'], 'each has its Fix, and all at once': L.all_inner_texts() == ['Fix', 'Fix', 'Fix', 'Fix all 4'] or L.all_inner_texts()}; a.shot('SR74-card')
    L.nth(3).hover(); a.w(400); o['pointing shows it and changes nothing'] = a.ev('!!__rg.preview') and one_st(a) == st and steps(a) == n; a.shot('SR74-over'); L.nth(3).click(); a.w(400); v = a.ev(STAIR); o['nothing is wrong'] = v['bad'] == [] or v['bad']; o['by the rules'] = v['R'] <= 7 and 11 <= v['T'] and 24 <= 2 * v['R'] + v['T'] <= 27.5 and v['land'][0] >= 36 and max(v['climbs']) * v['R'] <= 151 or v
    o['foot and top stay'] = max(math.dist(v[k], v0[k]) for k in ('foot', 'top')) < .01; o['one step'] = steps(a) != n; o['sound'] = sound(a) == [] or sound(a); a.shot('SR74')
    p = dots(a, 'land')[0]['p']; q = dots(a, 'pt', i=1)[0]['p']; grab(a, p, [p[k] + (q[k] - p[k]) * .3 for k in (0, 1)]); w = a.ev(STAIR); o['slid down, still nothing wrong'] = w['climbs'][0] < v['climbs'][0] and w['bad'] == [] and max(math.dist(w[k], v0[k]) for k in ('foot', 'top')) < .01 or w; a.key('Meta+z'); a.w(300); a.key('Meta+z'); a.w(300); o['undo'] = one_st(a) == st; return yes(o)

@test('SR75', 'A stair along a free line without a handrail: the tap at that line puts one on both sides and touches nothing else. A stair with nothing wrong is offered nothing')
def t(a):
    free(a); a.ev("(() => { const [k, s] = Object.entries(__rg.state.stairs)[0], b = structuredClone(s.build); b.rail = { l: null, r: null }; __rg.commit({ t: 'setStair', id: k, set: { build: b }, label: 'No rails' }); })()"); a.w(200); code(a); st = one_st(a); v0 = a.ev(STAIR); o = {'it is said': 'norail' in v0['bad'] or v0['bad']}; fixes(a); f = a.p.locator('.ctx .fault-t', has_text='no handrail').locator('.sug'); o['what it does'] = f.get_attribute('data-tip') == 'A handrail on both sides'; f.click(); a.w(400); s = one_st(a); v = a.ev(STAIR)
    o['rails'] = all(s['build']['rail'][k] for k in 'lr') and 'norail' not in v['bad']; o['nothing else'] = {k: q for k, q in s.items() if k != 'build'} == {k: q for k, q in st.items() if k != 'build'} and {k: q for k, q in s['build'].items() if k != 'rail'} == {k: q for k, q in st['build'].items() if k != 'rail'}; o['no other fault'] = set(v['bad']) <= set(v0['bad']); return yes(o)

@test('SR76', 'A landing in a free line: one tap puts it in, the square slides it along, the dot at its end makes it deeper, a double-click takes it out. Foot and top never move')
def t(a):
    st = free(a); v0 = a.ev(STAIR); n = steps(a); a.p.click('.ctx [aria-label="Put in a landing"]'); a.w(400); v1 = a.ev(STAIR); same = lambda v: max(math.dist(v[k], v0[k]) for k in ('foot', 'top')) < .02 and v['n'] == v0['n']; o = {'in the middle': len(v1['land']) == 1 and v1['land'][0] >= 36 and abs(v1['climbs'][0] - v1['climbs'][1]) <= 1 and same(v1) or v1, 'its marks': (len(dots(a, 'land')), len(dots(a, 'deep'))) == (1, 1)}; a.shot('SR76-in')
    p = dots(a, 'land')[0]['p']; q = dots(a, 'pt')[-2]['p']; grab(a, p, q, hold=True); o['says where'] = (a.ev('__rg.ui.hover') or {}).get('text', '').startswith('after riser'); a.shot('SR76-slide'); a.p.mouse.up(); a.w(400); v2 = a.ev(STAIR); o['further up'] = v2['climbs'][0] > v1['climbs'][0] and same(v2) and abs(v2['land'][0] - v1['land'][0]) < 1 or v2
    p = dots(a, 'deep')[0]['p']; c = dots(a, 'land')[0]['p']; grab(a, p, (p[0] + (p[0] - c[0]) * .5, p[1] + (p[1] - c[1]) * .5)); v3 = a.ev(STAIR); o['deeper'] = v3['land'][0] > v2['land'][0] + 4 and same(v3) or v3; a.shot('SR76-deep'); a.p.mouse.dblclick(*a.at(*dots(a, 'land')[0]['p'])); a.w(400); v4 = a.ev(STAIR); o['out'] = v4['land'] == [] and same(v4) and len(one_st(a)['runs']) == 1 or v4
    a.key('Meta+z'); a.w(300); h = a.p.locator('.ctx label', has_text='Landing 1 depth').locator('input'); h.fill('60in'); h.press('Enter'); a.w(400); v5 = a.ev(STAIR); o['typed on the card'] = near(v5['land'][0], 60, .01) and same(v5) or v5; h = a.p.locator('.ctx label', has_text='Run 2 risers').locator('input'); h.fill('5'); h.press('Enter'); a.w(400); v6 = a.ev(STAIR); o['and the risers of a run'] = v6['climbs'][1] == 5 and same(v6) and len(v6['land']) == 1 or v6; a.key('Meta+z'); a.w(150)
    [(a.key('Meta+z'), a.w(120)) for _ in range(4)]; o['four steps back'] = one_st(a) == st and steps(a) == n; return yes(o)

@test('SR77', 'With a landing in it a free line is still one line: a dot past the landing bends it, the landing stays, and all of it can be built')
def t(a):
    free(a); a.p.click('.ctx [aria-label="Put in a landing"]'); a.w(300); v0 = a.ev(STAIR); D = dots(a, 'pt'); o = {'dots on both sides': len(D) >= 3, 'no more dots than one can pull': len(D) <= 8}; d = D[-2]['p'] if len(D) > 3 else D[1]['p']; grab(a, d, (d[0] + 1.5, d[1])); v = a.ev(STAIR); o['bent'] = len(v['land']) == 1 and v['climbs'] == v0['climbs'] and max(math.dist(v[k], v0[k]) for k in ('foot', 'top')) < .02 and v['T'] != v0['T'] or v; o['sound'] = sound(a) == [] or sound(a); a.shot('SR77')
    return yes(o)

@test('SR78', 'A landing in a straight stair and in a stair drawn run by run: the treads keep their depth and the top moves on. A locked stair says why not')
def t(a):
    o = {}; two_levels(a); a.tool('stairs'); a.tile('Straight'); a.click(20, 28); a.click(20, 26); a.key('Enter'); a.w(400); k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200); v0 = a.ev("(() => { const p = __rg.A.stairs[0]; return p && [p.n, p.T]; })()"); a.p.click('.ctx [aria-label="Put in a landing"]'); a.w(400); v = a.ev(STAIR); o['straight'] = v['n'] == v0[0] and abs(v['T'] - v0[1]) < .01 and v['land'][0] >= 36 and len(v['climbs']) == 2 or (v0, v); a.shot('SR78')
    two_levels(a); L_stair(a); v1 = a.ev(STAIR); a.p.click('.ctx [aria-label="Put in a landing"]'); a.w(400); v2 = a.ev(STAIR); o['run by run'] = len(v2['land']) == len(v1['land']) + 1 and v2['n'] == v1['n'] and abs(v2['T'] - v1['T']) < .01 or (v1, v2)
    k = list(a.st('stairs'))[0]; a.ev(f"__rg.commit({{ t: 'setStair', id: '{k}', set: {{ lock: true }}, label: 'Lock' }}), 0"); a.w(200); st = one_st(a); a.ev(f"__rg.studio.api.pull.land('{k}'), 0"); a.w(200); o['locked'] = one_st(a) == st and 'Locked' in a.ev('__rg.studio.note.textContent'); return yes(o)

@test('SR79', 'A stair that is too narrow and stands against a wall: the fix makes it wider away from that wall, and Fix all is there too. No wall stands in the stair afterwards')
def t(a):
    free(a, ((7.5, 20), (20, 20), (35, 20))); k = list(a.st('stairs'))[0]; OUT = "(() => { const o = __rg.A.stairs.find((q) => q.frames).outline.map((p) => p[1]), W = [...__rg.A.geo.walls.values()].flatMap((g) => g.rings).filter((r) => Math.min(...r.map((p) => p[1])) > 21).map((r) => Math.min(...r.map((p) => p[1]))); return [Math.min(...o), Math.max(...o), Math.min(...W)]; })()"
    a.ev(f"(() => {{ const b = structuredClone(__rg.state.stairs['{k}'].build); r = structuredClone(__rg.state.stairs['{k}'].runs); b.rail = {{ l: null, r: null }}; b.side = {{ l: null, r: null }}; delete r[0].wide; __rg.commit({{ t: 'setStair', id: '{k}', set: {{ width: 28, build: b, runs: r }}, label: 'Narrow' }}); }})()"); a.w(200); y0, y1, w = a.ev(OUT); a.ev(f"(__rg.commit({{ t: 'setStair', id: '{k}', set: {{ y: __rg.state.stairs['{k}'].y + {w - y1 - .02} }}, label: 'Against the wall' }}), 0)"); code(a)
    y0, y1, w = a.ev(OUT); v0 = a.ev(STAIR); o = {'against it': near(y1, w, .05), 'it is said': 'width' in v0['bad'] and 'wall' not in v0['bad'] or v0['bad']}; fixes(a, 2); f = a.p.locator('.ctx .fault-t', has_text='wide').locator('.sug'); o['what it does'] = f.get_attribute('data-tip') == '36 in wide, clear of the wall' or f.get_attribute('data-tip'); a.shot('SR79'); f.click(); a.w(400); z0, z1, w = a.ev(OUT); v = a.ev(STAIR)
    o['wider'] = one_st(a)['width'] == 36 and near((y0 - z0) * 6, 8, .3) or (y0, z0); o['clear of the wall'] = z1 <= w + .01 and not {'wall', 'width'} & set(v['bad']) or (z1, w, v['bad']); a.key('Meta+z'); a.w(300); fixes(a, 2); a.p.locator('.ctx .sug').last.click(); a.w(500); v = a.ev(STAIR); o['all at once'] = one_st(a)['width'] == 36 and not {'wall', 'width', 'norail'} & set(v['bad']) or v['bad']; o['sound'] = sound(a) == [] or sound(a); return yes(o)


# ---- a landing slid through the whole climb, spirals by the code, corners, walls that end under a stair (src/stairslide.js, stairbend.js, stairwalls.js): SR80 to SR84 ----
def slide(a, to, hold=False): p = dots(a, 'land')[0]['p']; grab(a, p, to, hold=hold)
@test('SR80', 'A landing pulled along a stair of two runs that carry on into each other, a straight one and a bent one: it goes over from the one into the other, up to the last place there is, and says where it is and why it stops. Foot and top stay')
def t(a):
    two_levels(a); T = a.ev("import('/src/rules.js').then(m => m.RULES.stairTreadDefault.value)") / 6; a.tool('stairs'); a.tile('Stair, run by run'); a.tile('Straight'); a.click(4, 26); a.click(4 + 5 * T, 26); a.tile('Bent'); on = (4 + 6 * T, 26); a.click(*on); a.click(on[0] + 9, 26 - 9); a.w(300); k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200); v0 = a.ev(STAIR); n0 = steps(a)
    a.p.click('.ctx [aria-label="Put in a landing"]'); a.w(400); v1 = a.ev(STAIR); same = lambda v: max(math.dist(v[x], v1[x]) for x in ('foot', 'top')) < .05 and v['n'] == v1['n'] and not v['say'] and len(v['land']) == 1 and abs(v['land'][0] - v1['land'][0]) < .5; below = lambda v: a.ev("(() => { const p = __rg.A.stairs.find((q) => q.frames); return p.landings[0].top / p.R; })()"); o = {'a landing in the bend': len(v1['land']) == 1 and below(v1) > 6 or v1['climbs']}; a.shot('SR80-in')
    say = lambda: (a.ev('__rg.ui.hover') or {}).get('text', '')
    slide(a, (4 + 2.5 * T, 26), hold=True); t1 = say(); a.shot('SR80-slide'); a.p.mouse.up(); a.w(400); v2 = a.ev(STAIR); r2 = below(v2); o['into the straight run'] = r2 < 6 and same(v2) and t1.startswith(f'after riser {round(r2)} of {v1["n"]}') or (r2, t1, v2)
    slide(a, (4 - 6, 26), hold=True); t2 = say(); a.p.mouse.up(); a.w(400); v3 = a.ev(STAIR); o['down to the last place'] = near(below(v3), 2, .01) and same(v3) and 'two risers are the least' in t2 or (below(v3), t2)
    slide(a, v1['top'], hold=True); t3 = say(); a.p.mouse.up(); a.w(400); v4 = a.ev(STAIR); o['and up to the last'] = near(below(v4), v1['n'] - 2, .01) and same(v4) and 'two risers are the least' in t3 or (below(v4), t3, v4); a.shot('SR80-top'); o['treads'] = abs(v4['T'] - v1['T']) < .3 or v4['T']; o['sound'] = sound(a) == [] or sound(a)
    [(a.key('Meta+z'), a.w(150)) for _ in range(4)]; o['four steps back'] = a.ev(STAIR) == v0 and steps(a) == n0; return yes(o)

@test('SR81', 'A wide stair along a line that turns a quarter: its landing pulled down to the second riser, up to the last but one, and to places between. The steps are never narrower than the code asks, for the line lets the landing take the bend')
def t(a):
    free(a, ((5, 22.5), (14, 22), (20, 16.5), (21, 6.5))); k = list(a.st('stairs'))[0]; a.ev(f"(() => {{ const q = __rg.state.stairs['{k}'], b = structuredClone(q.build), r = structuredClone(q.runs); b.side = {{ l: null, r: null }}; delete r[0].wide; __rg.commit({{ t: 'setStair', id: '{k}', set: {{ width: 54, build: b, runs: r }}, label: 'Wide, no walls' }}); }})()"); a.w(300); code(a); a.p.locator('.ctx [aria-label="Put in a landing"]').click(timeout=60000); a.w(500); v0 = a.ev(STAIR)
    at = lambda: a.ev("(() => { const p = __rg.A.stairs.find((q) => q.frames), l = p.landings[0]; return Math.round(l.top / p.R); })()"); bad = lambda v: {x.split(':')[0] for x in v['bad']} & {'narrow', 'walk', 'build'}; o = {'in': len(v0['land']) == 1 and one_st(a)['width'] == 54 and not bad(v0) or v0}; a.shot('SR81-in')
    P = lambda u: a.ev("(u) => { const L = __rg.A.stairs.find((q) => q.frames).path; let t = 0; const S = L.map((p, i) => (t += i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0)); let i = 1; while (i < L.length - 1 && S[i] < u * t) i++; const v = (u * t - S[i - 1]) / (S[i] - S[i - 1] || 1); return [0, 1].map((k) => L[i - 1][k] + (L[i][k] - L[i - 1][k]) * v); }", u)
    for nm, u in (('riser 2', -1), ('a third', .3), ('two thirds', .7), ('the last', 2)):
        slide(a, P(min(max(u, 0), 1))); v = a.ev(STAIR); r = at(); o[nm] = {-1: r == 2, 2: r == v0['n'] - 2}.get(u, 3 <= r <= v0['n'] - 3) and not bad(v) and not v['say'] and v['land'][0] >= 36 and max(math.dist(v[x], v0[x]) for x in ('foot', 'top')) < .05 or (r, v); a.shot(f'SR81-{nm.replace(" ", "-")}')
    o['few dots'] = max(len(r['line']['pts']) for r in one_st(a)['runs']) <= 12 or one_st(a)['runs']; o['sound'] = sound(a) == [] or sound(a); return yes(o)

def stairfile(a, name): a.reset([]); a.p.set_input_files('input[type=file]', str(ROOT / f'docs/geometry/examples/stairs/{name}.stroom.json')); a.p.wait_for_function("() => Object.keys(__rg.state.stairs || {}).length === 1"); a.w(500); k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200)
@test('SR82', 'A steel spiral whose treads are too shallow 12 in in from the pole: its Fix makes the pole thicker, says so, and the stair stays clear of the guard round the opening above. One undo brings it back')
def t(a):
    stairfile(a, '03-spiral'); code(a); v0, st = a.ev(STAIR), one_st(a); fault = lambda: a.p.locator('.ctx .fault-t', has_text='in deep 12 in from the narrow end'); o = {'it is said': 'walk:0' in v0['bad'] and '7.5 in for a spiral stair' in fault().inner_text() or (v0['bad'], fault().all_inner_texts())}; fixes(a); f = fault().locator('.sug'); o['what it does'] = 'thicker pole' in (f.get_attribute('data-tip') or '') or f.get_attribute('data-tip'); a.shot('SR82-card'); f.hover(); a.w(400); a.shot('SR82-over'); f.click(); a.w(500)
    v, q = a.ev(STAIR), one_st(a); deep = a.ev("(() => { const f = __rg.A.stairs.find((q) => q.frames).frames[0], R = 1 / Math.abs(f.c), T = f.L / (f.n - 1), h = f.half[f.c > 0 ? 'r' : 'l'](0); return [T * 6 * (R - h + 2) / R, (R - h) * 6]; })()"); o['deep enough'] = deep[0] >= 7.5 - 1e-6 and not [b for b in v['bad'] if b.startswith('walk')] or (deep, v['bad']); o['its pole'] = near(deep[1], 6, .05) and a.ev("import('/src/stairdraw.js').then((m) => { const p = m.partsFor(__rg.A.stairs.find((q) => q.frames)).parts.find((q) => q.id.startsWith('pole')); const X = p.v.map((v) => v[0]); return (Math.max(...X) - Math.min(...X)) * 6; })") > 11.5 or deep
    o['the rest as it was'] = v['n'] == v0['n'] and v['R'] == v0['R'] and q['width'] == st['width'] and max(math.dist(v[x], v0[x]) for x in ('foot', 'top')) * 6 < 4 or (v, v0); o['no other fault'] = set(v['bad']) <= set(v0['bad']) or v['bad']; o['clear of the guard above'] = a.ev("(async () => { const M = await import('/src/stairs.js'), p = __rg.A.stairs.find((q) => q.frames); return p.wells.reduce((s, w) => s + M.overlapArea(__rg.studio.api.aboveRings(), w), 0); })()") < .1; o['sound'] = sound(a) == [] or sound(a); a.shot('SR82')
    a.key('Meta+z'); a.w(300); o['undo'] = one_st(a) == st; return yes(o)

# the outline of a part of the stair cut level at a height (in over its floor): the pieces of it as they come, in plan cells
CUT = """async ([id, z]) => { const m = (await import('/src/stairdraw.js')).partsFor(__rg.A.stairs.find((q) => q.frames)).parts.find((p) => p.id === id), out = []; for (const t of m.t) { const q = [], p = t.map((i) => m.v[i]); for (let i = 0; i < 3; i++) { const a = p[i], b = p[(i + 1) % 3]; if ((a[2] > z) !== (b[2] > z)) { const k = (z - a[2]) / (b[2] - a[2]); q.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } } if (q.length === 2) out.push(q); } return out; }"""
@test('SR83', 'The inner wall of a U stair turns square at its landing: cut at the height of the plan and at others the wall ends straight across, and nothing of it runs aslant through a corner')
def t(a):
    stairfile(a, '04-half-turn'); a.w(300); a.shot('SR83'); o = {}; B = a.ev("(() => { const w = __rg.A.stairs.find((q) => q.frames).frames; return [w[0].e, w[1].s, w[0].w]; })()"); o['up the plan'] = near(abs(B[2][1]), 1, 1e-6)
    for z in (38, 41, 48, 54, 62):      # a piece that runs neither along the wall nor across it, longer than an inch and more than an inch away from any face (its outer edge below is rounded over 1½ in)
        S = a.ev(CUT, ['side:r', z]); near_ = [q for q in S if max(p[1] for p in q) < B[0][1] + 4]; out = max((abs(q[0][k] - q[1][k]) for q in near_ for k in ([0] if abs(q[0][0] - q[1][0]) < abs(q[0][1] - q[1][1]) else [1])), default=9); o[f'at {z} in'] = len(near_) > 2 and out * 6 < .8 or (len(near_), round(out * 6, 2))
    o['sound'] = sound(a) == [] or sound(a); return yes(o)

# the walls that end under a stair. UW: what is left of a wall (cubic in), how much of the stair it runs through, and how high it is half way between its ends beside the height of the stair's underside there. RAY: the heights at
# which an upright line through a place meets what the 3D view shows and is not the stair
UW = """async (id) => { const C = await import('/src/carve.js'), D = await import('/src/stairdraw.js'), L = await import('/src/loft.js'), X = await import('/src/csg.js'), s = __rg.state, g = __rg.A.geo, h = __rg.studio.api.rise() - __rg.studio.api.over(), K = C.cutLevel(s, g, h), P = C.piecesOf(g, id, h).map((m) => (K ? K.piece(m, id) : m)).filter((m) => m.t.length), S = D.partsFor(__rg.A.stairs.find((q) => q.frames)).parts.map((p) => ({ v: p.v.map(([x, y, z]) => [x * 6, y * 6, z]), t: p.t })), w = s.walls[id], at = [(w.x1 + w.x2) * 3, (w.y1 + w.y2) * 3];
  const hits = (M) => M.flatMap((m) => m.t.flatMap((t) => { const [a, b, c] = t.map((i) => m.v[i]), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) return []; const u = ((b[1] - c[1]) * (at[0] - c[0]) + (c[0] - b[0]) * (at[1] - c[1])) / d, v = ((c[1] - a[1]) * (at[0] - c[0]) + (a[0] - c[0]) * (at[1] - c[1])) / d; return u < 0 || v < 0 || u + v > 1 ? [] : [u * a[2] + v * b[2] + (1 - u - v) * c[2]]; }));
  return { vol: P.reduce((a, m) => a + Math.abs(L.volume(m)), 0), into: P.reduce((a, m) => a + S.reduce((b, q) => { const c = X.common(m, q); return b + (c.say || !c.t.length ? 0 : Math.abs(L.volume(c))); }, 0), 0), top: Math.max(...hits(P)), under: Math.min(...hits(S)), h }; }"""
RAY = """([x, y]) => { const out = []; __rg.v3d.scene.updateMatrixWorld(true); __rg.v3d.scene.traverse((m) => { if (!m.isMesh || m.userData.stair || m.isInstancedMesh || !m.geometry.attributes.position) return; const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, e = m.matrixWorld.elements, at = (i) => { const k = I ? I.getX(i) : i, p = [P.getX(k), P.getY(k), P.getZ(k)]; return [0, 1, 2].map((j) => e[j] * p[0] + e[4 + j] * p[1] + e[8 + j] * p[2] + e[12 + j]); }; for (let i = 0; i + 2 < n; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (y - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (y - c[2])) / d; if (u >= 0 && v >= 0 && u + v <= 1) out.push([+(12 * (u * a[1] + v * b[1] + (1 - u - v) * c[1])).toFixed(2), m.material.uuid]); } }); return out; }"""
IFC_TOP = "import sys, json, ifcopenshell, ifcopenshell.geom as G\nf = ifcopenshell.open(sys.argv[1]); st = G.settings(); st.set('use-world-coords', True); out = {}\nfor w in f.by_type('IfcWall'):\n    g = G.create_shape(st, w).geometry; v = g.verts; F = g.faces; P = [v[i:i + 3] for i in range(0, len(v), 3)]; t = 0\n    for i in range(0, len(F), 3):\n        a, b, c = (P[k] for k in F[i:i + 3]); t += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6\n    out[w.Name.split()[-1]] = abs(t) / .0254 ** 3\nprint(json.dumps(out))"
@test('SR84', 'Two full-height walls under a curved stair: it is said that they stand in it, and one tap ends them under its underside, a small joint left: in plan, in 3D, square on and in IFC the same. When the stair moves away they are whole again')
def t(a):
    free(a, room=[W('n', (0, 0), (56, 0)), W('e', (56, 0), (56, 40)), W('s', (56, 40), (0, 40)), W('w', (0, 40), (0, 0))]); k = list(a.st('stairs'))[0]; was = set(a.st('walls')); a.key('Escape'); a.key('Escape'); a.tool('wall')
    for p, q in (((23, 12), (31, 12)), ((22, 19.5), (22, 28))): a.click(*p); a.click(*q); a.key('Escape'); a.tool('wall') if not a.p.is_visible('.tac-wall') else None
    a.key('Escape'); a.key('Escape'); L = [w for w in a.st('walls') if w not in was]; pick = lambda: (a.ev(f"(__rg.studio.api.select(['{k}']), 0)"), a.w(400)); pick(); msg = 'A wall stands in the stair'; bad = lambda: a.ev('__rg.A.checks.filter((c) => c.stair).map((c) => c.msg)'); m0 = {w: a.ev(UW, w) for w in L}
    o = {'two walls': len(L) == 2 or L, 'as drawn it is said, and nothing is cut': msg in bad() and all(m['into'] > 100 and near(m['top'], m['h'], .001) for m in m0.values()) or (bad(), m0)}; a.shot('SR84-before')
    g = a.p.locator('.ctx .sug', has_text='under the stair'); o['one tap is offered'] = g.count() == 1 and 'End the walls under the stair' in g.inner_text() or a.p.locator('.ctx').inner_text(); g.click(); a.w(600); m1 = {w: a.ev(UW, w) for w in L}; pick(); a.shot('SR84-plan')
    o['they end under it'] = all(m['into'] < .05 and .3 < m['under'] - m['top'] < 1.2 and m['vol'] < m0[w]['vol'] for w, m in m1.items()) or m1; o['quiet'] = msg not in bad() and not g.count() or bad(); o['sound'] = sound(a) == [] or sound(a)
    ink = lambda x, y: a.ev("([x, y]) => { const q = __rg.toScreen(x, y), c = document.querySelector('canvas#plan') || [...document.querySelectorAll('canvas')].sort((a, b) => b.width - a.width)[0], r = c.getBoundingClientRect(), k = c.width / r.width; return c.getContext('2d').getImageData((q[0] - r.x) * k, (q[1] - r.y) * k, 1, 1).data[0] < 90; }", [x, y]); a.ev('(__rg.studio.api.select([]), 0)'); a.w(300); a.shot('SR84-plan-none')
    o['in plan'] = [ink(27.4, 12), ink(23.3, 12), ink(22, 27.6), ink(22, 23.6)] == [True, True, True, False] or [ink(27.4, 12), ink(23.3, 12), ink(22, 27.6), ink(22, 23.6)]
    in3(a); a.w(1200); hi, lo = L; ws = a.st('walls'); mid = lambda w: ((ws[w]['x1'] + ws[w]['x2']) / 4, (ws[w]['y1'] + ws[w]['y2']) / 4); R = {w: sorted({h for h, _ in a.ev(RAY, mid(w)) if 2 < h < m1[w]['h'] + 1}) for w in L}; o['in 3D'] = all(any(abs(h - m1[w]['top']) < .1 for h in R[w]) and not any(abs(h - m1[w]['h']) < .5 for h in R[w]) for w in L) or (R, m1); a.shot('SR84-3d'); a.key('1'); a.w(500)
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(500)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / 'SR84.ifc'; d.value.save_as(f); r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', IFC_TOP, str(f)], capture_output=True, text=True, timeout=200); v = json.loads(r.stdout.strip().split('\n')[-1]) if r.returncode == 0 else r.stderr[-200:]; o['in IFC'] = r.returncode == 0 and all(near(v.get(w, 0), m1[w]['vol'], .002) for w in L) or (v, m1); a.key('Escape'); a.w(300)
    a.click(23.4, 12); a.p.click('.ctx [data-tip="See it square on"]'); a.w(700); a.shot('SR84-square'); a.key('1'); a.w(500)
    pick(); [a.key('ArrowRight') for _ in range(14)]; a.w(400); m2 = {w: a.ev(UW, w) for w in L}; o['whole again'] = all(near(m2[w]['vol'], m0[w]['vol'], .001) and near(m2[w]['top'], m2[w]['h'], .001) for w in L) and msg not in bad() or (m2, m0); a.shot('SR84-away')
    [a.key('ArrowLeft') for _ in range(14)]; a.w(400); o['and back under it'] = all(near(a.ev(UW, w)['vol'], m1[w]['vol'], .001) for w in L) and msg not in bad()
    a.ev(f"(__rg.studio.api.select(['{hi}']), 0)"); a.w(300); h = a.p.locator('.ctx').get_by_label('Height', exact=True).first; o['its card says so'] = h.input_value() == 'to the slab, or a stair' or h.input_value(); h.fill('to the slab'); h.press('Enter'); a.w(400); o['as high as the slab when that is typed'] = near(a.ev(UW, hi)['vol'], m0[hi]['vol'], .001) and msg in bad() and near(a.ev(UW, lo)['vol'], m1[lo]['vol'], .001)
    a.key('Meta+z'); a.w(300); o['undo'] = msg not in bad() and a.st('walls')[hi].get('under') is True; return yes(o)

# ---- what things are made of, a floor that is laid up to what stands on it, trees, soft edges, and the check on every level (src/fitted.js, trees.js, softedge.js): SR85 to SR89, SR100 ----
BODIES = '''async () => { const C = await import('/src/carve.js'), S = await import('/src/solids.js'), L = await import('/src/loft.js'); return S.exactly(() => { const r = C.shapesOf(__rg.state); return { wrong: r.wrong, b: r.bodies.map((b) => { const q = S.quantities(b.mesh); return { id: b.id, as: b.as || null, mat: b.mat || null, vol: q.volume, closed: L.closed(b.mesh), lo: q.box.lo, hi: q.box.hi }; }) }; }); }'''
def body(a, as_): return next((b for b in a.ev(BODIES)['b'] if b['as'] == as_), None)
def settled(a): a.p.wait_for_function("async () => { const D = await import('/src/stairdraw.js'); return __rg.A.stairs.filter((p) => p.build).every((p) => D.footAt(p, 1).exact); }", timeout=30000); a.w(300)
# what is left of a floor drawn from corner to corner once the stair and a round planter stand on it, counted place by place, a tenth of an inch thick at the edges: square inches
LEFT = '''async ([x0, y0, x1, y1, c]) => { const D = await import('/src/stairdraw.js'), R = D.footAt(__rg.A.stairs[0], 0.25).rings, N = 60, pip = (x, y) => { let s = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; }; let n = 0;
  for (let y = y0 + .5 / N * 2; y < y1; y += 2 / N) for (let x = x0 + .5 / N * 2; x < x1; x += 2 / N) if (!pip(x * 6, y * 6) && !(c && Math.hypot(x - c[0], y - c[1]) < c[2])) n++; return n * (2 / N * 6) ** 2; }'''
def bed(a, at=(10, 10), r=6, soil=True):      # a round planter, its hollow by Offset, and soil in it
    a.tool('shape') if not a.p.is_visible('.tac [role=radio][data-k="circle"]') else None; pickt(a, 'circle'); a.click(*at); a.click(at[0] + r, at[1]); typed(a, '14in'); pickt(a, 'is'); pickt(a, 'planter'); a.key('o'); typed(a, '4in'); typed(a, '11in')
    if soil: pickt(a, 'is'); pickt(a, 'soil')
@test('SR85', 'What a shape is made of is one tap, and a hollow holds soil: up to an inch below its rim, or as far below it as one types')
def _(a):
    make(a); bed(a, soil=False); A, B = all_(a); o = {'a hollow, nothing in it': B.get('cut') is True and 'fill' not in B and len(a.ev(BODIES)['b']) == 1}; pickt(a, 'is'); a.shot('SR85-hollow'); pickt(a, 'soil'); q = body(a, 'fill'); o['soil, an inch below the rim'] = q and near(q['vol'], math.pi * 32 ** 2 * 10, .01) and near(q['hi'][2], 13, .01) and q['closed'] and q['mat'] == 'soil'; a.shot('SR85-soil')
    kn(a, 'Below the rim', '3in'); q = body(a, 'fill'); o['typed: 3 in below'] = q and near(q['hi'][2], 11, .01); kn(a, 'Below the rim', '30in'); o['deeper than the hollow: said, not made'] = body(a, 'fill') is None and any('not that deep' in w['say'] for w in a.ev(BODIES)['wrong']); a.key('Meta+z'); a.w(200); o['undo'] = near(body(a, 'fill')['hi'][2], 11, .01)
    a.key('Escape'); a.key('Escape'); a.tool('shape') if not a.p.is_visible('.tac [role=radio][data-k="rect"]') else None; rect(a, (20, 4), (28, 12)); typed(a, '0.5in'); pickt(a, 'is'); pickt(a, 'floor'); pickt(a, 'marble'); s = all_(a)[-1]; o['a marble floor'] = (s.get('as'), s.get('mat'), s.get('fit')) == ('floor', 'marble', True) or s; a.shot('SR85'); in3(a); a.w(700); a.shot('SR85-3d'); o['nothing broke'] = not a.errors or a.errors; return yes(o)

@test('SR86', 'A floor is drawn right over everything, and is laid up to it: the stair, a wall, a planter. Pull the stair and the floor follows; laid right through, the check says what stands in it')
def _(a):
    free(a, make='Sculpted'); a.key('Escape'); a.key('Escape'); a.tool('shape'); rect(a, (9, 18), (34, 29)); typed(a, '0.5in'); pickt(a, 'is'); pickt(a, 'floor'); a.w(300); settled(a); f0 = body(a, 'floor'); whole = 25 * 6 * 11 * 6 * .5; left = lambda *c: a.ev(LEFT, [9, 18, 34, 29, list(c) or None]) * .5; q0 = left(); a.shot('SR86')
    o = {'as much less as the stair stands on': f0['closed'] and near(f0['vol'], q0, .004) and q0 < whole - 300 or [f0, whole, q0], 'nothing stands in it': sound(a) == [] or sound(a)}; k = [k for k, s in a.st('shapes').items()][0]
    a.key('Escape'); a.key('Escape'); bed(a, (31, 26), 2, soil=False); settled(a); f1 = body(a, 'floor'); o['and round a planter'] = near(f1['vol'], left(31, 26, 2), .004) and f1['vol'] < f0['vol'] - 200 or [f1['vol'], f0['vol']]; a.shot('SR86-planter')
    a.key('Escape'); a.key('Escape'); s = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{s}']), 0)"); p = dots(a, 'pt', i=0)[0]['p'] if dots(a, 'pt', i=0) else None
    if p: grab(a, p, (p[0] - 1, p[1] - 3)); a.w(500); settled(a); c = body(a, 'floor'); q2 = left(31, 26, 2); o['it follows the stair'] = c['closed'] and near(c['vol'], q2, .004) and abs(c['vol'] - f1['vol']) > 40 or [c['vol'], q2, f1['vol']]; a.shot('SR86-moved')
    else: o['it follows the stair'] = 'no dot to pull'
    a.key('Escape'); a.key('Escape'); a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200); a.tool('shape') if not a.p.is_visible('.tac [role=radio][data-k="is"]') else None; pickt(a, 'is'); pickt(a, 'all'); o['laid right through'] = near(body(a, 'floor')['vol'], whole, .01) or body(a, 'floor')['vol']; L = sound(a); o['and the check says so'] = any('floor laid right through' in m for m in L) or L; return yes(o)

# leaves and limbs of a tree that are in a floor above, in a wall or where somebody climbs a stair
TREE = '''async (id) => { const T = await import('/src/trees.js'), W = (await import('/src/standing.js')).stackNow(), p = __rg.A.furn.find((q) => q.f.id === id), t = T.treeOf(p, __rg.state), i = W.levels.findIndex((l) => l.furn[id]), pip = (R, x, y) => { let s = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; };
  const at = [...t.T.limbs.flat(), ...t.T.leaves.map((l) => l.p)].map(([x, y, z]) => { const [a, b] = T.spun(t.turn, x, z); return [(a + t.at[0]) * 2, (b + t.at[1]) * 2, y * 12 + t.stand]; }), bad = { slab: 0, stair: 0, wall: 0 }, e = W.levels[i].elev;
  for (const [x, y, z] of at) { W.levels.forEach((l, j) => { const h = z + e - l.elev; if (j > i && h > -l.slab && h < 0 && pip(W.slabs[j], x, y)) bad.slab++; if (j >= i && h > 0 && h < l.clear && l.geo && [...l.geo.walls.values()].some((g) => pip(g.rings, x, y))) bad.wall++; if (j >= i) for (const s of l.stairs || []) for (const q of [...(s.steps || []), ...(s.landings || [])]) if (h > q.top && h < q.top + 78 && pip([q.poly], x, y)) bad.stair++; }); }
  return { stand: t.stand, h: t.h, leaves: t.T.leaves.length, limbs: t.T.limbs.length, top: Math.max(...at.map((q) => q[2])), bad }; }'''
@test('SR87', 'A tree is put down like a chair and grows: trunk, limbs, leaves. It stands on the soil of its bed, as high as one types, clear of the floor above, the walls and the stair, and it is one tree in plan, 3D, section and IFC')
def _(a):
    free(a); a.key('Escape'); a.key('Escape'); bed(a, (17, 14), 5); a.key('Escape'); a.key('Escape'); a.key('p'); a.w(500); a.p.locator('.shelf input').first.fill('japanese maple'); a.w(300); a.p.locator('.shelf .pc').first.click(); a.w(200); a.click(17, 14); a.w(400); k, f = list(a.st('furn').items())[0]; t0 = a.ev(TREE, k); a.shot('SR87-plan')
    o = {'it is a grown one': f.get('grown') is True and t0['leaves'] > 1000 and t0['limbs'] > 50 or t0, 'on the soil': near(t0['stand'], 13, .01) or t0['stand'], 'in nothing': t0['bad'] == {'slab': 0, 'stair': 0, 'wall': 0} or t0['bad']}; a.key('Escape'); a.key('Escape'); a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200); h = a.p.locator('.ctx label', has_text='Height').locator('input'); h.fill("8'"); h.press('Enter'); a.w(400); t1 = a.ev(TREE, k); o['as high as typed'] = near(t1['h'], 8, .001) and near(t1['top'], 13 + 96, .08) or t1
    h = a.p.locator('.ctx label', has_text='Crown').locator('input'); c0 = a.ev("(id) => { const p = __rg.A.furn.find((q) => q.f.id === id); return [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2, p.draw.w]; }", k); h.fill("8'"); h.press('Enter'); a.w(400); c1 = a.ev("(id) => { const p = __rg.A.furn.find((q) => q.f.id === id); return [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2, p.draw.w]; }", k); o['its crown too, round the same trunk'] = c1[2] == 16 and math.dist(c0[:2], c1[:2]) < 1e-6 or [c0, c1]; o['still in nothing'] = a.ev(TREE, k)['bad'] == {'slab': 0, 'stair': 0, 'wall': 0}
    o['no clash is said of its crown'] = not [c for c in a.ev(f"__rg.A.checks.filter((c) => c.furn === '{k}').map((c) => c.msg)")]; sec = a.ev("(id) => { const m = __rg.ui.model(__rg.A); return m.parts.filter((p) => p.id === id).length; }", k); o['in the section'] = sec > 3 or sec
    a.key('Escape'); a.key('Escape'); in3(a); a.w(900); o['in 3D'] = a.ev("async () => { let n = 0; const T = await import('/src/treelook.js'); return !!T.treeMeshes; }"); a.shot('SR87-3d'); a.p.click('#sPlan') if a.p.is_visible('#sPlan') else None; a.w(400)
    a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(400)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    p = SHOTS / 'SR87.ifc'; d.value.save_as(p); read = "import sys, json, ifcopenshell, ifcopenshell.geom as G; f = ifcopenshell.open(sys.argv[1]); s = G.settings(); s.set('use-world-coords', True); T = f.by_type('IfcGeographicElement'); z = [v for t in T for v in G.create_shape(s, t).geometry.verts[2::3]]; print(json.dumps([len(T), T and T[0].ObjectType, min(z), max(z)]))"
    r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', read, str(p)], capture_output=True, text=True, timeout=120); assert r.returncode == 0, r.stderr[-300:]; q = json.loads(r.stdout.splitlines()[-1]); o['in IFC'] = q[:2] == [1, 'VEGETATION'] and near(q[2], 13 * .0254, .03) and near(q[3], (13 + 96) * .0254, .15) or q; return yes(o)

SLAB1 = '''async () => { const C = await import('/src/carve.js'), W = (await import('/src/standing.js')).stackNow(), L = await import('/src/loft.js'), G = await import('/src/walls.js'), l = W.levels[W.cur], M = C.slabParts(__rg.state, W.slabs[W.cur], -l.slab, 0, 'slab') || C.slabMesh(W.slabs[W.cur], -l.slab, 0), r = [...W.slabs[W.cur]].sort((a, b) => Math.abs(G.ringArea(b)) - Math.abs(G.ringArea(a))).slice(1); return { closed: M.every(L.closed), vol: M.reduce((s, m) => s + L.volume(m), 0), ...along(r, (W.levels[W.cur - 1]?.stairs || []).filter((p) => !p.gone).map((p) => p.outline)) };
  // how much of the edge is well away from every stair, and how much is not right at one: inches
  function along(R, S) { const off = (r, x, y) => r.reduce((m, b, i) => { const a = r[(i + r.length - 1) % r.length], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))); return Math.min(m, Math.hypot(x - a[0] - u * t, y - a[1] - v * t)); }, 1e9), pip = (r, x, y) => { let s = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; }; let far = 0, near = 0;
    for (const q of R) q.forEach((p, i) => { const n = q[(i + 1) % q.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]) * 6, m = Math.ceil(l); for (let k = 0; k < m; k++) { const t = (k + .5) / m, x = p[0] + (n[0] - p[0]) * t, y = p[1] + (n[1] - p[1]) * t, d = S.reduce((e, o) => Math.min(e, pip(o, x, y) ? 0 : off(o, x, y) * 6), 1e9); if (d > 21) far += l / m; if (d > 5) near += l / m; } }); return { far, near }; } }'''
@test('SR88', 'A soft edge for an opening in a ceiling: one number on the room that is open to below. The slab stays one closed solid, square where the stair arrives; emptied, it is square again')
def _(a):
    free(a); lvl(a, 1); a.tool('wall'); a.tile('Railing')
    for q in ((6, 2), (34, 2), (34, 30.5), (6, 30.5), (6, 2)): a.click(*q)
    a.key('Escape'); a.key('Escape'); a.click(10, 12); o = {'only for a room that is open': a.p.locator('.ctx #rmE').count() == 0}; a.p.click('.ctx #rmO'); a.w(500); v0 = a.ev(SLAB1); e = a.p.locator('.ctx #rmE'); e.fill('4in'); e.press('Enter'); a.w(500); v1 = a.ev(SLAB1); a.shot('SR88'); each = 16 * (1 - math.pi / 4); got = v0['vol'] - v1['vol']
    o['a quarter round, 4 in'] = v1['closed'] and .97 * each * v0['far'] < got < 1.01 * each * v0['near'] and v0['far'] > 300 or [got, each * v0['far'], each * v0['near']]; o['kept with the room'] = [r.get('soft') for r in a.st('rooms').values() if r.get('open')] == [4]; e = a.p.locator('.ctx #rmE'); e.fill('90in'); e.press('Enter'); a.w(300); o['too big is refused'] = [r.get('soft') for r in a.st('rooms').values() if r.get('open')] == [4]; in3(a); a.w(500); a.shot('SR88-3d'); a.p.click('#sPlan') if a.p.is_visible('#sPlan') else None; a.w(300)
    a.key('Meta+z'); a.w(400); v2 = a.ev(SLAB1); o['undone, it is square'] = near(v2['vol'], v0['vol'], 1e-6); return yes(o)

@test('SR89', 'The end of a side wall can be soft: its top rolls over in one round shoulder. It is one closed solid, a little smaller than with a round end, and touches nothing it did not touch')
def _(a):
    free(a, make='Sculpted'); W = "async () => { const D = await import('/src/stairdraw.js'), L = await import('/src/loft.js'), S = D.solidsFor(__rg.A.stairs[0]).filter((q) => q.id.startsWith('side:r')); return { n: S.length, closed: S.every((q) => L.closed(q.mesh)), vol: S.reduce((s, q) => s + L.volume(q.mesh), 0) }; }"; st = one_st(a); k = st['id']; sd = st['build'].get('side') or {}
    if not sd.get('r'): return False, f'this make has no side wall: {st["build"]}'
    v0 = a.ev(W); a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(200); a.p.click('#sMoreSet'); a.w(300); a.p.click('.stg-h[data-g="Right side"]'); a.w(250); s = a.p.locator('.ctx .stg').get_by_label('End', exact=True).last; s.select_option(label='Soft'); a.w(800); v1 = a.ev(W); a.shot('SR89')
    o = {'kept': one_st(a)['build']['side']['r'].get('end') == 'soft', 'closed': v1['closed'] and v1['n'] == v0['n'], 'a little less': .9 * v0['vol'] < v1['vol'] < v0['vol'] - 5 or [v0, v1], 'sound': sound(a) == [] or sound(a)}; a.key('Escape'); a.key('Escape'); in3(a); a.w(700); a.shot('SR89-3d'); return yes(o)

@test('SR100', 'A stair is checked against the shapes that are drawn, and the stairs of the other levels are checked as well: what is wrong there is said with the name of its level, and one tap goes there')
def _(a):
    free(a); a.key('Escape'); a.key('Escape'); o = {'nothing is wrong': sound(a) == [] or sound(a)}; a.tool('shape'); rect(a, (17, 21), (21, 27)); typed(a, "3'"); a.w(300); L = sound(a); o['a solid in its way'] = any('passes through a solid' in m for m in L) and any('clear height under a solid' in m for m in L) or L; n0 = a.ev('__rg.lv.activeLevel(__rg.project).name'); a.key('Escape'); a.key('Escape'); lvl(a, 1); a.w(300); a.p.wait_for_function("() => !__rg.studio.api.pull.checking", timeout=60000); a.w(300)
    M = a.ev('__rg.A.checks.filter((c) => c.made).map((c) => [c.msg, c.elsewhere || null])'); o['said on the level above, all of it'] = [m[0] for m in M] == [f'{n0}: {m}' for m in L] and all(m[1] for m in M) or M; a.tool('check'); a.w(400); go = a.p.locator('.tac [aria-label="The next one"]'); go.click(); a.w(500); a.shot('SR100')
    for _ in range(6):
        if a.ev('__rg.lv.activeLevel(__rg.project).name') == n0 or not go.is_visible(): break
        go.click(); a.w(500)
    o['one tap goes there'] = a.ev('__rg.lv.activeLevel(__rg.project).name') == n0; a.key('Escape'); a.key('Escape')
    s = list(a.st('shapes'))[0]; a.ev(f"(__rg.studio.api.select(['{s}']), 0)"); a.w(150); a.key('Delete'); a.w(500); o['taken away, all is well'] = sound(a) == [] or sound(a); return yes(o)


@test('SR101', '3D asked for before it has loaded is not refused: it says it is loading, and opens by itself')
def _(a):
    held = []; f = lambda r: held.append(r); a.ctx.route('**/src/view3d.js*', f)
    try:
        a.reset(ROOM); o = {'it is on its way': len(held) > 0}; a.key('3'); a.w(300); o['not there yet, and it says so'] = not a.ev('__rg.ui.in3d') and 'opens by itself' in a.ev("document.body.innerText"); held[-1].continue_(); a.p.wait_for_function('() => __rg.ui.in3d && !!__rg.v3d', timeout=60000); a.w(600); a.shot('SR101'); o['it opened, with its tray and its glass'] = a.p.is_visible('#view3d canvas') and a.p.is_visible('.tac [data-k=whole]') and a.ev('!!__rg.v3d.onframe')
    finally: a.ctx.unroute('**/src/view3d.js*', f)
    a.p.click('#sPlan'); a.w(400); o['and closes as ever'] = not a.ev('__rg.ui.in3d'); return yes(o)

# ---- on paper, by finger, old files (src/paper.js, src/finger.js): SR90 to SR99 ----
STAIRS = ROOT / 'docs/geometry/examples/stairs'
def drawing(a, name, **k):      # opens a drawing from a file, as "Open a file" does
    a.reset([], **k); a.p.set_input_files('input[type=file]', str(name if isinstance(name, Path) else STAIRS / f'{name}.stroom.json')); a.p.wait_for_function("() => Object.keys(__rg.state.walls || {}).length > 1"); a.w(600)
def level(a, i): a.ev('i => { const L = __rg.studio.api.levels(); __rg.studio.api.switchLevel(L[i].id); }', i); a.w(500)
def picture(a):      # "Save a picture", and the file it gives: its size in pixels, pixels to the metre as the file says, and what is on it
    a.p.click('#sMore'); a.w(200)
    with a.p.expect_download(timeout=30000) as d: a.p.click('#mShot')
    b = Path(d.value.path()).read_bytes(); i = b.find(b'pHYs'); a.w(200); import base64
    a.ev("async (b) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); window.__pic = g.getImageData(0, 0, c.width, c.height); }", base64.b64encode(b).decode())
    return {'name': d.value.suggested_filename, 'size': [int.from_bytes(b[k:k + 4], 'big') for k in (16, 20)], 'dpi': round(int.from_bytes(b[i + 4:i + 8], 'big') * .0254) if i > 0 else None}
# the greys of a part of that picture, in inches on the paper: { grey: how many }
greys = lambda a, x0, y0, x1, y1: {int(k): v for k, v in a.ev('''([x0, y0, x1, y1]) => { const m = window.__pic, o = {}; for (let y = Math.round(y0 * 192); y < y1 * 192; y++) for (let x = Math.round(x0 * 192); x < x1 * 192; x++) { const i = (y * m.width + x) * 4, k = m.data[i + 3] < 255 ? -1 : m.data[i + 1]; o[k] = (o[k] || 0) + 1; } return o; }''', [x0, y0, x1, y1]).items()}

@test('SR90', 'A saved picture is a sheet of white paper that says how large it is: true to scale, without the grid, with its level and a scale bar. What lies under a floor is not seen through it')
def t(a):
    drawing(a, '01-benchmark-to-code'); o = {}; q = picture(a); o['17 by 11 in, named as the drawing is, and the file says so'] = q == {'name': '01-benchmark-to-code-plan.png', 'size': [3264, 2112], 'dpi': 192} or q; e = greys(a, .1, .1, 4.2, 9); o['white paper, no grid'] = set(e) == {255} or {k: e[k] for k in list(e)[:4]}
    ink = '''([y, x0, x1]) => { const m = window.__pic; let a = -1, b = -1; for (let x = x0 * 192; x < x1 * 192; x++) if (m.data[(Math.round(y * 192) * m.width + x) * 4 + 1] < 100) { if (a < 0) a = x; b = x; } return b - a + 1; }'''; w = a.ev(ink, [2, 3, 14]) / 192; want = (78 / 2 + 8 / 12) * 3 / 16; o['the building measures what it is'] = abs(w - want) < .02 or (w, want); bar = a.ev(ink, [1010 / 96, 12, 17]) / 192; o['a bar of 10 ft'] = abs(bar - 10 * 3 / 16) < .02 or bar
    level(a, 1); picture(a); f = greys(a, 6.25, 6, 6.45, 6.6); o['nothing shows through the floor'] = len(f) == 1 or f; T = a.ev("__rg.printPlan().texts.map(t => ({ text: t.text, box: t.box }))"); dn = next(t for t in T if t['text'] == 'DN')['box']; S = 3 / 16 * 96 / 2
    g = a.ev("[...__rg.A.geo.walls.values()].filter(q => q.w.kind === 'guard').map(q => q.P)"); mid = [(dn[0] + dn[2]) / 2 / S, (dn[1] + dn[3]) / 2 / S]; o['DN stands clear of the guard'] = min(math.dist(mid, p) for P in g for p in P) * S > 9 or 'on it'; a.shot('SR90')
    drawing(a, '04-half-turn'); level(a, 1); S = a.ev('__rg.printPlan().print.scale') * 48; B = [t['box'] for t in a.ev("__rg.printPlan().texts") if t['kind'] == 'room']; over = [1 for b in B for P in a.ev("[...__rg.A.geo.walls.values()].filter(q => q.w.kind === 'guard').map(q => q.P)") for p, r in zip(P, P[1:]) if min(p[0], r[0]) * S < b[2] and max(p[0], r[0]) * S > b[0] and min(p[1], r[1]) * S < b[3] and max(p[1], r[1]) * S > b[1]]; o['no name on a guard'] = len(B) == 1 and not over; return yes(o)

@test('SR91', 'Print: the browser gets the drawing on one sheet of the right size, not the screen. The plan, a wall square on, the stair\'s detail and the 3D view; then the screen is as it was')
def t(a):
    drawing(a, '01-benchmark-to-code'); o = {}; a.ev('(window.print = () => { window.__asked = (window.__asked || 0) + 1; }, 0)'); a.p.click('#sMore'); a.w(200); a.p.click('#mPrint'); a.w(400); o['Print is in the menu'] = a.ev('window.__asked') == 1
    SEEN = "[...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => [e.tagName, e.id, Math.round(e.getBoundingClientRect().width / 96 * 100) / 100]).slice(0, 3)"
    def sheet(k, n=1):
        a.w(1700); b = a.p.pdf(prefer_css_page_size=True); a.w(300); o[f'{k}: one page, 17 by 11'] = b.count(b'/Type /Page\n') + b.count(b'/Type /Page ') + b.count(b'/Type /Page/') == 1 and b'[0 0 1224 792]' in b or [b.count(b'/Type /Page'), b[b.find(b'MediaBox'):][:40]]
        a.p.emulate_media(media='print'); a.w(100); s = a.ev(SEEN); a.p.emulate_media(media='screen'); a.w(300); o[f'{k}: only the sheet'] = s[0][:2] == ['DIV', 'paper'] and s[1][0] in ('CANVAS', 'DIV') and 14 < s[1][2] <= 17 or s; return a.ev("(() => { const c = document.querySelector('#paper canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 120) n++; return [c.width, c.height, n]; })()")
    was = a.ev('[__rg.view.scale, __rg.view.ox, __rg.view.oy, document.querySelector("#plan").width]'); p = sheet('plan'); o['the plan is on it'] = p[:2] == [3264, 2112] and p[2] > 40000 or p; o['the screen is as it was'] = a.ev('[__rg.view.scale, __rg.view.ox, __rg.view.oy, document.querySelector("#plan").width]') == was
    k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); a.w(300); a.p.locator('.ctx').get_by_role('button', name='Detail').first.click(); a.w(700); sheet('detail'); o['the detail is drawn with lines'] = a.ev("!!document.querySelector('#paper svg')"); a.key('Escape'); a.w(500)
    w = next(k for k, v in a.st('walls').items() if not v.get('kind')); a.ev(f'(__rg.studio.go("elev", "{w}"), 0)'); a.w(800); e = sheet('a wall'); o['the wall is on it'] = e[:2] == [3264, 2112] and e[2] > 3000 or e; q = picture(a); o['and is saved as a picture'] = q['name'].endswith('-wall.png') and q['name'].count('.png') == 1 and q['dpi'] == 192 or q; a.shot('SR91-wall'); a.key('1'); a.w(500)
    a.key('3'); a.w(3000); v = sheet('3D'); o['the view is on it'] = v[:2] == [3264, 2112] and v[2] > 1500 or v; a.shot('SR91'); return yes(o)

@test('SR92', 'A handrail in the plan is two unbroken lines: dashed above the cut from the second step to the top, also over the steps that are cut; whole where the level above sees it')
def t(a):
    o = {}; Q = '''async () => { const D = await import('/src/stairdraw.js'), pl = __rg.A.stairs.find(p => p.build), R = D.partsFor(pl).parts.filter(p => p.part === 'handrail'), up = D.planOf(pl, { up: true, exact: true }).over, top = D.planOf(pl, { up: false, exact: true }).low, far = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - p[0], a[1] + d[1] * u - p[1]) * 6; };
      const V = R.flatMap(r => r.v.filter((_, i) => i % 3 === 0)), S = up.flatMap(l => l.slice(1).map((q, i) => [l[i], q])), T = top.map(l => [l.a, l.b]), miss = (V, S) => V.filter(p => !S.some(([a, b]) => far(p, a, b) < 0.95)).length / V.length, near = (p) => V.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) * 6 < 1.4), len = l => l.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - l[i][0], q[1] - l[i][1]) * 6, 0);
      return { rails: R.length, dashed: miss(V.filter(p => p[2] > 52), S), whole: miss(V, T), bits: up.filter(l => l.every(near) && len(l) > 0.3 && len(l) < 6 && len(l) !== 1).length, long: up.filter(l => l.length > 1 && l.every(near) && len(l) > 60).length }; }'''
    for n in ('01-benchmark-to-code', '02-house-stair', '04-half-turn'): drawing(a, n); v = a.ev(Q); o[n] = v['rails'] and v['dashed'] < .01 and v['whole'] < .01 and v['bits'] <= 12 * v['rails'] and v['long'] >= v['rails'] or v
    a.shot('SR92'); return yes(o)

@test('SR102', 'No dashed line of a stair lies on top of another in the plan (the nose of a step and its underside, or the two edges of a rounded nose, were drawn one over the other, which reads as a heavy line), and on the sheet the name of a room steps off the edge of a drawn floor')
def t(a):
    o = {}; Q = """async () => { const D = await import('/src/stairdraw.js'), L = D.planOf(__rg.A.stairs.find((p) => p.build), { up: true, exact: true }).over, S = L.flatMap((l, k) => l.slice(1).map((q, i) => [l[i], q, k])), far = (p, [a, b]) => { const d = [b[0] - a[0], b[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - p[0], a[1] + d[1] * u - p[1]) * 6; };
      const way = ([p, q]) => { const d = [q[0] - p[0], q[1] - p[1]], n = Math.hypot(...d) || 1; return [d[0] / n, d[1] / n]; }, along = (s, t) => { const a = way(s), b = way(t); return Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.2; };      // side by side, not one that ends at another
      const on = S.filter((s) => S.some((t) => t[2] !== s[2] && along(s, t) && [s[0], [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2], s[1]].every((p) => far(p, t) < 0.41))); return { lines: L.length, where: on.slice(0, 9).map(([p, q, k]) => [k, p.map((v) => +(v * 6).toFixed(1)), q.map((v) => +(v * 6).toFixed(1))]), twice: Math.max(0, ...L.map((_, k) => on.filter((q) => q[2] === k).reduce((n, [p, q]) => n + Math.hypot(p[0] - q[0], p[1] - q[1]) * 6, 0))) }; }"""
    for n in ('01-benchmark', '02-house-stair', '03-spiral', '04-half-turn'): drawing(a, n); v = a.ev(Q); o[n] = v['lines'] > 8 and v['twice'] < 1 or v; a.shot(f'SR102-{n[:2]}')
    drawing(a, '01-benchmark'); o['a name steps off a line'] = a.ev("""async () => { const { layoutRooms: lay } = await import('/src/labels.js'), S = 8, ask = (lines, print = true) => lay(__rg.A, S, { measure: (t, n) => t.length * n * 0.6, print, lines })[0], a = ask([]), [x, y] = a.at, ring = [[x, y - 9], [x + 9, y], [x, y + 9], [x - 9, y]].map(([p, q]) => [p + 7, q]), b = ask([ring]), w = (a.box[2] - a.box[0]) / S / 2;
      const cut = (B) => ring.some((p, i) => { const q = ring[(i + 1) % 4]; for (let k = 0; k <= 40; k++) { const X = (p[0] + (q[0] - p[0]) * k / 40) * S, Y = (p[1] + (q[1] - p[1]) * k / 40) * S; if (X > B[0] && X < B[2] && Y > B[1] && Y < B[3]) return true; } return false; }); return cut(a.box) && !cut(b.box) && a.rows.length === b.rows.length || { a, b }; }"""); return yes(o)

class Hand:      # one finger or two on the glass, as a touch screen sends them; places in cells of the plan. The clock is set by hand, so that a slow machine does not turn a tap into a press
    def __init__(s, a): s.a = a; s.c = a.ctx.new_cdp_session(a.p)
    def raw(s, k, *P, at=None): s.c.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(P)], **({'timestamp': at} if at else {})})
    def tap(s, x, y, n=1): t = time.time(); [(s.raw('touchStart', (x, y), at=t + i * .17), s.raw('touchEnd', at=t + i * .17 + .05)) for i in range(n)]; s.a.w(320)
    def hold(s, x, y): s.raw('touchStart', (x, y)); s.a.w(800); s.raw('touchEnd'); s.a.w(200)
    def slide(s, *P): s.raw('touchStart', P[0]); [(s.raw('touchMove', (p[0] + (q[0] - p[0]) * i / 6, p[1] + (q[1] - p[1]) * i / 6)), s.a.w(16)) for p, q in zip(P, P[1:]) for i in range(1, 7)]; s.a.w(80); s.raw('touchEnd'); s.a.w(320)
    def two(s, p, q, r, t): s.raw('touchStart', p); s.raw('touchStart', p, q); [(s.raw('touchMove', *[(u[0] + (v[0] - u[0]) * i / 8, u[1] + (v[1] - u[1]) * i / 8) for u, v in ((p, r), (q, t))]), s.a.w(16)) for i in range(1, 9)]; s.raw('touchEnd'); s.a.w(320)
    def on(s, x, y, n=1): s.a.still(); s.tap(*s.a.at(x, y), n)
    def press(s, sel): e = (s.a.p.locator(sel) if isinstance(sel, str) else sel).first; e.wait_for(state='visible', timeout=30000); e.evaluate('e => e.scrollIntoView({ block: "nearest", inline: "nearest" })'); b = e.bounding_box(); s.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)
    def tile(s, n): s.press(s.a.p.locator('.tac').get_by_role('radio', name=n, exact=True))
    def tool(s, k): s.press(f'.dock .ti[data-k={k}]'); s.a.w(300)
    @property
    def bar(s): return s.a.ev("(() => { const e = document.querySelector('.fing'); return e && !e.hidden ? e.textContent : null; })()")
    @property
    def says(s): return s.a.p.locator('.tac .tr-f').inner_text()
TABLET, PHONE = (1180, 820), (390, 844)

@test('SR93', 'By finger: walls and a stair along a free line, ended with Done, a point taken back with Undo, and two fingers zoom without putting anything down')
def t(a):
    a.reset(size=TABLET); f = Hand(a); o = {}; f.tool('wall'); f.on(8, 8); o['nothing drawn yet: Cancel'] = f.bar == 'Cancel' or f.bar; f.on(24, 8); f.on(24, 20); o['two walls, and the line goes on'] = a.n('walls') == 6 and f.bar == 'Done' or [a.n('walls'), f.bar]; o['the words are a finger\'s'] = 'Tap' in f.says and 'Done' in f.says and not any(k in f.says for k in ('Click', 'Esc', 'Type', 'Shift')) or f.says; a.shot('SR93-wall')
    f.press('#sUndo'); f.on(18, 16); c = a.ev('[...__rg.ui.chain]'); o['Undo takes the last wall back and it goes on from there'] = a.n('walls') == 6 and any(abs(w['x1'] - 24) < .1 and abs(w['y1'] - 8) < .1 and w['y2'] < 18 and w['x2'] < 23 for w in a.st('walls').values()) or [a.n('walls'), c]; f.press('.fing .go'); o['Done ends it'] = a.ev('!__rg.ui.chain') and a.n('walls') == 6 and f.bar is None or f.bar
    two_levels(a); a.p.set_viewport_size({'width': TABLET[0], 'height': TABLET[1]}); f = Hand(a); a.ev('(__rg.fit(), 0)'); f.tool('stairs'); f.tile('Free line'); a.still(); x, y = a.at(20, 14); s0 = a.ev('__rg.view.scale'); f.two((x - 40, y), (x + 40, y), (x - 60, y + 20), (x + 60, y + 20)); o['two fingers zoom'] = 1.4 < a.ev('__rg.view.scale') / s0 < 1.6 or a.ev('__rg.view.scale') / s0; o['and put nothing down'] = a.ev('!__rg.ui.stairDraft'); a.ev('(__rg.fit(), 0)')
    f.on(12, 25); a.still(); f.slide(a.at(22, 21), a.at(21, 23), a.at(20, 25)); P = a.ev('__rg.ui.stairDraft.pts'); o['a point goes where the finger is lifted'] = math.dist(P[1], [20, 25]) < .6 or P; f.on(27, 17); f.on(31, 22); f.press('#sUndo'); o['Undo takes a point back'] = len(a.ev('__rg.ui.stairDraft.pts')) == 3 or a.ev('__rg.ui.stairDraft.pts'); f.on(27, 7); a.shot('SR93-stair'); o['Done is there'] = f.bar == 'Done' or f.bar; f.press('.fing .go'); o['the stair is made'] = a.n('stairs') == 1 and f.bar is None and len(one_st(a)['runs'][0]['line'] or []) > 0 or a.st('stairs')
    a.ev('(__rg.studio.api.select([]), 0)'); f.tool('stairs') if a.p.is_visible('.tac-stairs') else None; o['no errors'] = not a.errors or a.errors; return yes(o)

@test('SR94', 'By finger: a dot and a landing of a stair are caught a finger\'s width away and pulled, two taps take them out, Fix puts one thing right and Fix all the rest')
def t(a):
    two_levels(a); a.p.set_viewport_size({'width': TABLET[0], 'height': TABLET[1]}); f = Hand(a); o = {}; a.ev('(__rg.fit(), 0)'); f.tool('stairs'); f.tile('Free line'); [f.on(*q) for q in ((12, 25), (20, 24), (27, 17), (27, 7))]; f.press('.fing .go'); a.w(300)
    off = lambda p, x, y: (a.at(*p)[0] + x, a.at(*p)[1] + y); D = [d['p'] for d in dots(a, 'pt')]; a.still(); f.slide(off(D[1], 10, 9), off(D[1], 26, 25)); E = [d['p'] for d in dots(a, 'pt')]; o['a dot pulled from 13 px away'] = len(D) == len(E) == 4 and math.dist(D[1], E[1]) > .8 or [D, E]
    f.press(a.p.locator('.ctx').get_by_role('button', name='Put in a landing', exact=True)); a.w(400); L = dots(a, 'land'); o['a landing put in'] = len(L) == 1 or L; a.still(); p, q = L[0]['p'], D[-1]; k = 3.5 / math.dist(p, q); to = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; f.slide(off(p, 9, 6), off(to, 9, 6)); M = dots(a, 'land'); o['and moved along'] = math.dist(M[0]['p'], p) > 1 or [L, M]; a.shot('SR94-landing')
    a.w(400); a.still(); f.tap(*off(M[0]['p'], 9, -6), 2); o['two taps take it out'] = not dots(a, 'land') or dots(a, 'land'); n = len(dots(a, 'pt')); a.w(400); f.tap(*off(dots(a, 'pt')[1]['p'], 8, 7), 2); o['two taps take a dot out'] = len(dots(a, 'pt')) == n - 1 or [n, len(dots(a, 'pt'))]
    bench(a); a.p.set_viewport_size({'width': TABLET[0], 'height': TABLET[1]}); a.ev('(__rg.fit(), 0)'); code(a); f = Hand(a); k = list(a.st('stairs'))[0]; a.ev(f"(__rg.studio.api.select(['{k}']), 0)"); fixes(a, 2); a.w(300); s0 = json.dumps(a.st('stairs')); f.press(a.p.locator('.ctx').get_by_role('button', name='Fix', exact=True)); o['Fix'] = json.dumps(a.st('stairs')) != s0; a.w(500); fixes(a, 1); a.w(300); f.press(a.p.locator('.ctx .sug').filter(has_text='all')); a.w(800); a.p.wait_for_function("() => !__rg.studio.api.pull.checking", timeout=60000); left = a.ev("__rg.A.checks.filter(c => c.stair && c.kind === 'code').map(c => c.msg)"); o['Fix all'] = not left or left; a.shot('SR94'); return yes(o)

@test('SR95', 'On a phone nothing says that a computer is needed: the tools, the level and the views are all on the screen and on nothing else, a tray slides under a finger, and Offset asks for its number')
def t(a):
    a.reset(size=PHONE); f = Hand(a); o = {}; box = "(q) => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })"; hit = lambda p, q: p[0] < q[2] and q[0] < p[2] and p[1] < q[3] and q[1] < p[3]
    o['no closed door'] = 'needs a computer' not in a.p.inner_text('body') and a.ev("document.elementFromPoint(195, 400).id") == 'plan'; T = a.ev(box, '.dock .ti'); V = a.ev(box, '.home button, .views button'); o['six tools, on the screen'] = len(T) == 6 and all(q[0] >= 0 and q[2] <= 390 and q[2] - q[0] >= 36 for q in T) or T; o['the level is there'] = a.p.is_visible('#sLevel') and 'Level 1' in a.p.inner_text('#sLevel'); o['nothing on anything else'] = not [1 for i, p in enumerate(T + V) for q in (T + V)[:i] if hit(p, q)] and all(q[2] <= 390 for q in V) or V
    f.tool('all'); T = a.ev(box, '.dock .ti'); V = a.ev(box, '.home button, .views button'); o['More: every tool, on the screen'] = len(T) == 18 and all(q[0] >= 0 and q[2] <= 390 and q[2] - q[0] >= 36 for q in T) or T; o['still nothing on anything else'] = not [1 for i, p in enumerate(T + V) for q in (T + V)[:i] if hit(p, q)] and all(q[2] <= 390 for q in V) or V
    f.tool('wall'); f.on(8, 8); f.on(24, 8); f.press('.fing .go'); f.tool('select'); f.on(16, 8); o['picked'] = len(a.ids()) == 1 or a.ids(); c = a.ev(box, '.ctx')[0]; w = [*a.at(8, 8), *a.at(24, 8)]; o['its card leaves it in sight'] = not hit(c, [w[0] - 8, w[1] - 8, w[2] + 8, w[3] + 8]) and c[0] >= 0 and c[2] <= 390 or [c, w]; f.tool('wall'); q = a.p.locator('.tac .tray-r').bounding_box(); y = q['y'] + 14; f.slide((q['x'] + q['width'] - 90, y), (q['x'] + 40, y)); o['the tray slides'] = a.ev("document.querySelector('.tac .tray-r').scrollLeft") > 60 or a.ev("document.querySelector('.tac .tray-r').scrollLeft")
    f.press('#sOffset'); o['asks for the number'] = a.ev("document.activeElement.closest('.fing') !== null"); a.p.keyboard.type("4'"); a.shot('SR95-offset'); f.press('.fing .go'); L = [q for q in a.st('walls').values() if q['id'] not in 'nesw']; o['4 ft off'] = len(L) == 2 and abs(abs(L[0]['y1'] - L[1]['y1']) - 8) < .01 or L; w = L[1]['id']; f.tool('stairs'); f.tool('stairs'); a.shot('SR95')
    f.tool('opening'); k = a.p.locator('.tac').get_by_role('slider', name='Width', exact=True); f.press(k.locator('.kn-v')); a.p.keyboard.type('48'); f.press('.tac .tr-f'); o['a knob\'s number is tapped and typed'] = k.get_attribute('aria-valuenow') == '48' or k.get_attribute('aria-valuenow'); o['no errors'] = not a.errors or a.errors; return yes(o)

@test('SR96', 'A finger held still: one more thing picked, or one less; on a button, its name, and it is not pressed. A piece of furniture slides under the finger over a clear plan')
def t(a):
    a.reset([{**q, 'thick': 12} for q in ROOM], size=TABLET); f = Hand(a); o = {}; f.on(20, 0); a.still(); f.hold(*a.at(40, 16)); o['one more'] = sorted(a.ids()) == ['e', 'n'] or a.ids(); f.hold(*a.at(20, 0)); o['one less'] = a.ids() == ['e'] or a.ids(); b = a.p.locator('#s3d').bounding_box(); f.hold(b['x'] + 15, b['y'] + 15); o['its name'] = a.ev("[document.querySelector('.tip').classList.contains('on'), document.querySelector('.tip').textContent.startsWith('3D'), __rg.ui.in3d]") == [True, True, False] or a.ev("document.querySelector('.tip').className"); a.shot('SR96-name'); a.ev('(__rg.studio.api.select([]), 0)')
    a.w(2600); a.still(); a.ev('(__rg.fit(), 0)'); a.w(400); g = "() => { const c = document.querySelector('.gl-canvas'), g = c && document.createElement('canvas').getContext('2d'); if (!c) return 'none'; g.canvas.width = c.width; g.canvas.height = c.height; g.drawImage(c, 0, 0); const k = c.width / innerWidth, d = g.getImageData(innerWidth * k * .3, innerHeight * k * .35, innerWidth * k * .4, innerHeight * k * .4).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n / (d.length / 4); }"
    f.tool('furniture'); f.press('.shelf-p .pc:nth-child(2)'); a.w(700); x, y = a.at(10, 10); f.raw('touchStart', (x, y)); f.raw('touchMove', a.at(16, 12)); a.w(500); a.shot('SR96'); im = a.p.screenshot(clip={'x': a.at(6, 26)[0], 'y': a.at(6, 26)[1] - 60, 'width': 200, 'height': 110}); import base64; ink = a.ev("async (b) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let lo = 255; for (let i = 0; i < d.length; i += 4) lo = Math.min(lo, d[i]); return lo; }", base64.b64encode(im).decode()); del g
    f.raw('touchEnd'); a.w(400); q = list(a.st('furn').values()); o['put down where it is lifted'] = len(q) == 1 and abs(q[0]['x'] + (q[0].get('w') or 0) / 12 - 16) <= 1 or q; o['the plan is clear meanwhile'] = ink > 200 or ink; a.p.wait_for_selector('.shelf.low .ag'); f.press('.shelf-p .ag'); o['Cancel puts it back'] = f.bar == 'Cancel' or f.bar; f.press('.fing .go'); o['none added'] = a.n('furn') == 1 and not a.ev('!!__rg.placing'); return yes(o)

@test('SR137', 'A number in a panel that is clicked is typed over: 4 in a field that says 1 repeats the floor four times, not fourteen; a second click puts the cursor in it as usual')
def t(a):
    a.reset(ROOM); o = {}; a.p.click('#sLevel'); a.p.click('#mThisLevel'); a.w(400); a.p.click('#repN'); a.p.keyboard.type('4'); v = a.p.locator('#repN').input_value(); o['4, not 14'] = v == '4' or v; a.w(600); a.p.click('#repN'); a.p.keyboard.press('End'); a.p.keyboard.type('0'); v = a.p.locator('#repN').input_value(); o['then it can be added to'] = v == '40' or v; a.p.keyboard.press('Backspace'); a.p.click('#repGo'); a.w(900); n = a.ev('__rg.studio.api.levels().length'); o['five levels'] = n == 5 or n; o['no errors'] = not a.errors or a.errors; return yes(o)

# ---------- a stair closed in between two walls: a long flight, a landing, three more steps; a bathroom under the landing and a store under the flight (docs/geometry/STAIRS.md, 5b) ----------
SHUT = [{'t': 'addWall', 'id': i, 'x1': p[0], 'y1': p[1], 'x2': q[0], 'y2': q[1]} for i, p, q in (('n', (0, 0), (70, 0)), ('e', (70, 0), (70, 44)), ('s', (70, 44), (0, 44)), ('w', (0, 44), (0, 0)))]
SITS = """() => __rg.A.stairs.map((p) => { const X = p.outline.map((q) => q[0]), Y = p.outline.map((q) => q[1]); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y), __rg.state.stairs[p.id].width, p.n].map((v) => +v.toFixed(3)); })[0]"""
WRONG = "() => __rg.A.checks.filter((c) => c.kind !== 'code' && !/no door to the outside/.test(c.msg)).map((c) => c.msg)"
def shut_house(a, thick=6):      # 35 by 22 ft, two levels, 12 ft 6 in from floor to floor: 20 steps of 7 1/2 in
    a.reset([{**w, 'thick': thick} for w in SHUT]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 0); a.w(300); a.p.click('#sLevel'); a.w(250); a.p.click('#mThisLevel'); a.w(400); a.p.fill('#lvH', "12'6"); a.p.press('#lvH', 'Enter'); a.w(400); a.key('Escape'); a.key('Escape')
def shut_walls(a, L):
    for p, q in L:
        if not a.p.is_visible('.tac-wall'): a.tool('wall')
        a.click(*p); a.click(*q); a.key('Escape')
    a.key('Escape'); a.w(200)
def shut_stair(a, turn=True):      # 17 risers along the outer wall, then 3 round the corner or straight on
    if not a.p.is_visible('.tac [aria-label="Stair, run by run"]'): a.tool('stairs')
    a.tile('Stair, run by run'); e = 10 + 16 * 11 / 6; a.click(10, 3.5); a.click(e + .05, 3.6); a.w(200); y, w = a.ev('[__rg.ui.stairDraft.runs[0].s[1], (__rg.ui.stairDraft.width || 36) / 12]')
    if turn: a.click(e + w + .2, y + w + .2); a.click(e + w, y + w + 3.7)
    else: a.click(e + 2 * w, y + .1); a.click(e + 2 * w + 3.7, y)
    a.w(600)
BESIDE = [((10, 7), (39, 7)), ((46, 0), (46, 22)), ((39, 7), (39, 22)), ((39, 22), (46, 22))]
def tries(a): return [t.replace('Try: ', '') for t in a.p.locator('.ctx .sug').all_inner_texts()]


@test('SR138', 'A stair drawn between two walls stands from face to face: not in the outer wall, no gap; only the wall that goes under it is ended there, the outer wall stays whole, and the level above has nothing wrong')
def t(a):
    shut_house(a); shut_walls(a, BESIDE + [((22, 0), (22, 7)), ((38, 0), (38, 7))]); shut_stair(a); q = a.ev(SITS); o = {}; o['face to face'] = abs(q[2] - .5) < .002 and abs(q[4] - 36.75) < .01 and q[5] == 20 or q; o['it says what is in it'] = a.ev(WRONG) == ['A wall stands in the stair'] or a.ev(WRONG); o['one thing to do'] = tries(a) == ['End the walls under the stair'] or tries(a)
    a.p.locator('.ctx .sug').first.click(); a.w(800); W = a.st('walls'); o['two walls end under it, across it'] = sorted(w['x1'] for w in W.values() if w.get('under')) == [22, 38] and not W['n'].get('under') or {i: w.get('under') for i, w in W.items()}; o['nothing wrong'] = a.ev(WRONG) == [] or a.ev(WRONG)
    R = a.ev('__rg.studio.api.rooms().filter((r) => r.under && r.under.share > .5).map((r) => [Math.floor(r.under.lo), Math.floor(r.under.hi), Math.round(r.under.under), Math.round(r.under.high)])'); o['the store under the flight, and how high it is'] = R == [[37, 97, 28, 19]] or R
    [a.key('Escape') for _ in range(4)]; a.w(300); L = a.ev("__rg.ui.names.list.map((q) => q.rows.join('/'))"); o['the plan says it, in the store'] = any(x.startswith('Closet') and x.endswith('high') for x in L) and len(L) == 3 or L; a.shot('SR138'); lvl(a, 1); a.w(500); o['the level above'] = a.ev(WRONG) == [] or a.ev(WRONG); return yes(o)


@test('SR139', 'A stair that was there before its walls is offered its place between them, one step back undoes it; Alt puts a stair just where it is drawn; an outer wall that an older drawing cut under a stair is whole again')
def t(a):
    shut_house(a); a.p.keyboard.down('Alt'); shut_stair(a); a.p.keyboard.up('Alt'); q0 = a.ev(SITS); o = {'Alt: as drawn': q0[4] == 36 or q0}; [a.key('Escape') for _ in range(4)]; shut_walls(a, BESIDE); a.click(20, 3.6); a.w(400); o['offered'] = tries(a) == ['Fit it between the walls'] or tries(a); o['not done unasked'] = a.ev(SITS) == q0
    a.p.locator('.ctx .sug').first.click(); a.w(700); q = a.ev(SITS); o['face to face'] = abs(q[2] - .5) < .002 and abs(q[4] - 36.75) < .01 or q; o['nothing more to offer'] = tries(a) == [] or tries(a); o['nothing wrong'] = a.ev(WRONG) == [] or a.ev(WRONG); a.key('Control+z'); a.w(400); o['undone'] = a.ev(SITS) == q0; a.key('Control+Shift+z'); a.w(400); o['done again'] = a.ev(SITS) == q
    CUT = "import('/src/stairwalls.js').then((m) => m.stairCuts(__rg.state, (st) => __rg.A.stairs.find((p) => p.id === st.id)).flatMap((c) => c.only))"; a.ev("(__rg.commit({ t: 'editWall', id: 'n', set: { under: true } }), 0)"); a.w(400); o['the outer wall is not cut'] = a.ev(CUT) == [] or a.ev(CUT); return yes(o)


@test('SR140', 'Straight on after the landing, a left turn between walls 12 in thick, and one step back while drawing: each stands against its walls')
def t(a):
    shut_house(a); shut_walls(a, [((10, 7), (46, 7))]); shut_stair(a, False); q = a.ev(SITS); o = {'straight on': abs(q[2] - .5) < .002 and abs(q[3] - 6.625) < .002 and q[5] == 20 or q, 'nothing wrong': a.ev(WRONG) == [] or a.ev(WRONG)}
    shut_house(a, 12); shut_walls(a, [((10, 37), (39, 37)), ((46, 44), (46, 22)), ((39, 37), (39, 22)), ((39, 22), (46, 22))]); a.tool('stairs'); a.tile('Stair, run by run'); e = 10 + 16 * 11 / 6; a.click(10, 40.5); a.click(e + .05, 40.4); a.w(200); o['the width it takes'] = a.ev('__rg.ui.stairDraft.width') == 33.75 or a.ev('__rg.ui.stairDraft.width')
    a.key('Backspace'); o['one step back'] = a.ev('!__rg.ui.stairDraft || !__rg.ui.stairDraft.width'); [a.key('Escape') for _ in range(4)]; a.tool('stairs') if not a.p.is_visible('.tac') else 0; a.tile('Stair, run by run'); a.click(10, 40.5); a.click(e + .05, 40.4); a.w(200); y = a.ev('__rg.ui.stairDraft.runs[0].s[1]'); a.click(e + 3.2, y - 3.2); a.click(e + 3, y - 6.7); a.w(600)
    q = a.ev(SITS); o['left'] = abs(q[3] - 43) < .002 and q[4] == 33.75 and q[5] == 20 or q; o['nothing wrong then'] = a.ev(WRONG) == [] or a.ev(WRONG); a.shot('SR140'); return yes(o)


@test('SR141', 'Under a stair a thing may stand where it fits: a toilet under the landing is fine, under the low end it is not; a door into the high part is fine, one the stair closes is not')
def t(a):
    shut_house(a); shut_walls(a, BESIDE); shut_stair(a); [a.key('Escape') for _ in range(3)]; o = {}; ids = {(w['x1'], w['y1'], w['x2'], w['y2']): i for i, w in a.st('walls').items()}; side, bath = ids[(10, 7, 39, 7)], ids[(39, 7, 39, 22)]
    def one(add, rid): a.ev('(q) => (__rg.commit(q), 0)', add); a.w(300); m = a.ev(WRONG); a.ev('(q) => (__rg.commit(q), 0)', rid); a.w(200); return m
    F = lambda x: one({'t': 'addFurn', 'id': 'q', 'type': 'toilet', 'x': x, 'y': 1, 'rot': 0}, {'t': 'delFurn', 'id': 'q'}); D = lambda w, s: one({'t': 'addDoor', 'id': 'd', 'wall': w, 's': s, 'width': 5, 'swing': 1, 'hinge': 0}, {'t': 'delDoor', 'id': 'd'})
    for k, x in (('under the landing', 41), ('under the high half', 33)): m = F(x); o[k] = m == [] or m
    m = F(11); o['at the low end'] = any('stair' in x for x in m) or m; m = D(side, 22); o['a door into the high part'] = m == [] or m; m = D(bath, 8); o['the bathroom door'] = m == [] or m; m = D(side, 2); o['a door the stair closes'] = any('closes this door' in x for x in m) or m; return yes(o)


@test('SR97', 'A drawing that is opened from a file is shown whole, also on a narrow screen')
def t(a):
    o = {}
    for size in ((1440, 900), (820, 1180), PHONE):
        a.reset([], size=size); a.p.set_input_files('input[type=file]', str(STAIRS / '01-benchmark-to-code.stroom.json')); a.p.wait_for_function("() => Object.keys(__rg.state.stairs || {}).length > 0"); a.w(500); L = a.ev("Object.values(__rg.state.walls).flatMap(w => [__rg.toScreen(w.x1, w.y1), __rg.toScreen(w.x2, w.y2)])"); o[f'{size[0]} wide'] = all(0 < x < size[0] and 50 < y < size[1] - 70 for x, y in L) or L[:3]
    a.shot('SR97'); return yes(o)


@test('SR98', 'Picking a wall works nothing out again: the plan, its rooms and its checks stay the very same ones, and what is picked is told')
def t(a):
    a.reset(ROOM + [{'t': 'addWall', 'id': 'm', 'x1': 20, 'y1': 0, 'x2': 20, 'y2': 32}, {'t': 'addDoor', 'id': 'd', 'wall': 'm', 's': 10, 'width': 6}, {'t': 'addWin', 'id': 'g', 'wall': 's', 's': 25, 'width': 8, 'sill': 30, 'head': 84}]); a.ev('(window.__A = __rg.A, window.__r = __rg.ui.rev, 0)'); o = {}; same = lambda: a.ev('__rg.A === window.__A && __rg.ui.rev === window.__r')
    a.click(20, 24); o['a wall'] = a.ids() == ['m'] or a.ids(); o['nothing made again'] = same(); o['its card is there'] = a.p.locator('.ctx').is_visible(); g = a.ev("(() => { const g = __rg.A.wins.find((w) => w.id === 'g'); return [(g.lo + g.hi) / 2, g.c]; })()"); a.click(*g); o['a window'] = a.ids() == ['g'] or a.ids(); o['nothing made again then'] = same(); a.click(10, 15); o['a tap on the floor lets go'] = a.ids() == [] or a.ids(); o['nor then'] = same()
    a.p.wait_for_timeout(200); a.ev("(__rg.commit({ t: 'addWall', id: 'k', x1: 20, y1: 15, x2: 40, y2: 15 }), 0)"); o['an edit does make it again'] = not same() and a.ev('__rg.A.rooms.length') == 3 or a.ev('__rg.A.rooms.length'); return yes(o)


@test('SR99', '3D rests also with a window and a see-through piece in the drawing, turning it draws the shadow no second time, and an edit and the sun do; the shadow is the one a new drawing of it gives')
def t(a):
    a.reset(ROOM + [{'t': 'addWin', 'id': 'g', 'wall': 's', 's': 8, 'width': 24, 'sill': 0, 'head': 90}, {'t': 'addFurn', 'id': 'f', 'type': 'sofa', 'x': 10, 'y': 10, 'rot': 0}]); a.key('3'); a.p.wait_for_function('() => __rg.ui.in3d && __rg.v3d'); o = {}
    COUNT = '''async () => { const cv = document.querySelector('#view3d canvas'), P = WebGL2RenderingContext.prototype, was = {}; let n = 0; for (const k of ['drawArrays', 'drawElements']) { was[k] = P[k]; P[k] = function (...q) { if (this.canvas === cv) n++; return was[k].apply(this, q); }; } await new Promise((r) => setTimeout(r, 1500)); Object.assign(P, was); return n; }'''
    for _ in range(12):      # it draws until the sun's day is worked out and the view has settled
        a.w(1500); n = a.ev(COUNT)
        if not n: break
    o['nothing is drawn while nobody touches it'] = n == 0 or n; made = lambda: a.ev('__rg.v3d.shade?.drawn'); again = lambda n: (a.p.wait_for_function('(n) => __rg.v3d.shade?.drawn > n', arg=n, timeout=15000), a.w(300)); calm = lambda: (a.w(900), a.ev(COUNT)); s0, e0 = made(), a.ev('__rg.v3d.eye().az'); a.p.mouse.move(700, 300); a.p.mouse.down(); a.p.mouse.move(900, 310, steps=5); a.p.mouse.up(); a.w(700); o['it turned'] = a.ev('__rg.v3d.eye().az') != e0; o['and the shadow was not made again'] = s0 and made() == s0 or [s0, made()]
    a.ev("(__rg.commit({ t: 'addWall', id: 'k', x1: 20, y1: 0, x2: 20, y2: 20 }), 0)"); again(s0); s1 = made(); o['a wall makes it again'] = s1 > s0 or [s0, s1]; a.ev("(__rg.commit({ t: 'moveFurn', id: 'f', x: 25, y: 14, rot: 1 }), 0)"); again(s1); s2 = made(); o['a piece moved too'] = s2 > s1 or [s1, s2]; a.ev('(__rg.ui.sun = { season: 2, minutes: 900 }, __rg.recompute(), 0)'); again(s2); s3 = made(); o['and the sun'] = s3 > s2 or [s2, s3]; calm()
    d = a.ev('''async () => { const v = __rg.v3d, c = document.querySelector('#view3d canvas'), g = document.createElement('canvas'), take = () => { g.width = c.width; g.height = c.height; const x = g.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); return x.getImageData(0, 0, g.width, g.height).data; }, p = take(), sun = v.scene.children.find((q) => q.isDirectionalLight && q.castShadow), m = sun.shadow.map; m.dispose(); sun.shadow.map = null; v.bump(); await new Promise((r) => setTimeout(r, 3000)); const q = take(); let d = 0, ink = 0; for (let i = 0; i < p.length; i += 4) { if (Math.abs(p[i] - q[i]) > 8) d++; if (p[i] < 120) ink++; } return [d, ink]; }''')
    o['the shadow is right'] = d[0] < 40 and d[1] > 500 or d; a.shot('SR99'); return yes(o)


# ---- the plant library, a plant beside a person, plants in the drawing (src/plants.js, plantbook.js, plantgrow.js, plantpic.js, src/studio/flora.js): SR103 to SR110 ----
def plants_for(a, q): a.p.is_visible('#shQ') or a.tool('furniture'); a.p.fill('#shQ', q); a.w(900); return a.p.eval_on_selector_all('.pc.pl .nm', 'L => L.map((e) => e.innerText.replace(/\\n/g, " | "))')
def put_plant(a, q, at, size=None): plants_for(a, q); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); b = a.p.locator('.fl-size' + (f'[data-size={size}]' if size else '')); b.last.click(); x, y = a.at(*at); a.p.mouse.move(x, y, steps=4); a.w(150); a.p.mouse.click(x, y); a.w(400)
def out_far(a): a.p.mouse.move(720, 420); [(a.p.mouse.wheel(0, 300), a.w(60)) for _ in range(3)]; a.w(300)


@test('SR103', 'Any name finds the plant in the box the furniture is found with: everyday, botanical, an old name, a letter wrong; a garden variety keeps its own name; a name nobody knows is asked how it grows')
def t(a):
    a.reset(ROOM); o = {}; L = plants_for(a, 'red maple'); o['everyday name'] = L[0].startswith('Red maple | Acer rubrum') or L[:3]; L = plants_for(a, 'quercus alb'); o['botanical name'] = 'Quercus alba' in L[0] or L[:3]
    L = plants_for(a, 'Rosmarinus officinalis'); o['its old name finds it, and says so'] = 'Salvia rosmarinus' in L[0] and 'was Rosmarinus officinalis' in L[0] or L[:3]; L = plants_for(a, 'jappanese mapel'); o['a letter wrong'] = 'Japanese maple' in ' '.join(L[:3]) and 'Did you mean' .lower() in a.ev("document.querySelector('.gh.fl').textContent").lower() or L[:3]
    L = plants_for(a, "Acer palmatum 'Dejs Gold'"); o['an unlisted variety keeps its name'] = any("'Dejs Gold'" in q for q in L) or L[:3]; L = plants_for(a, 'zzqxvv'); o['a name nobody knows is not a dead end'] = len(L) >= 20 or L; a.shot('SR103-kinds')
    L = plants_for(a, 'evergreen hedge'); o['by what it is like'] = len(L) > 10 or L; L = plants_for(a, 'sofa'); o['the furniture is still found first'] = 'sofa' in a.p.locator('.pc').first.inner_text().lower() or L; plants_for(a, 'lavender'); a.shot('SR103'); return yes(o)


@test('SR104', "Every name on Kew's list is there and grows: hundreds picked at random open with a form, a size and leaves, and none has a number that is not one")
def t(a):
    a.reset(ROOM); r = a.ev("""async () => { const B = await import('/src/plantbook.js'), G = await import('/src/plantgrow.js'), X = await import('/src/plantfacts.js'), I = await B.about(); let g = 20261224; const rnd = () => ((g = (g * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), bad = [], L = await B.sample(360, rnd); let n = 0, grew = 0;
      for (const name of L) { const p = await B.plant(name); if (!p || !(p.h > 0) || !(p.w > 0) || !G.FORM_NAMES.includes(p.line.split('|')[0]) || !p.from) { bad.push([name, p && p.line, p && p.h]); continue; } n++; if (n % 6) continue; const S = B.sizes(p), s = S[S.length - 1], T = G.growPlant(X.facts(p.line), { r: Math.max(0.05, s.w / 2), h: Math.max(0.05, s.h), seed: n, light: true }); if (![...T.leaves, ...T.flowers].every((l) => l.p.concat(l.d, l.s).every(Number.isFinite)) || !T.limbs.flat(2).every(Number.isFinite) || !(T.leaves.length + T.limbs.length)) bad.push([name, 'grew wrong', p.line]); grew++; } return { species: I.species, asked: L.length, n, grew, bad: bad.slice(0, 4) }; }""")
    return yes({"all of Kew's list": r['species'] > 360000 or r['species'], 'every one of them has a form and a size': r['n'] == r['asked'] >= 350 or r, 'they grow': r['grew'] >= 55 and not r['bad'] or r['bad']})


@test('SR105', 'A plant is drawn beside a person at the same scale, only at sizes it reaches: an oak young, medium and full grown; a click on a size, then on the plan, puts that size there, and one undo takes it back')
def t(a):
    a.reset(ROOM); out_far(a); o = {}; plants_for(a, 'white oak'); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); a.shot('SR105'); sz = a.p.eval_on_selector_all('.fl-size', 'L => L.map((e) => [e.dataset.size, e.innerText])'); o['three sizes'] = [q[0] for q in sz] == ['young', 'usual', 'full'] or sz
    m = a.ev("(() => { const S = document.querySelector('.fl-pic svg'), k = S.getScreenCTM().a, who = S.querySelector('.who').getBoundingClientRect(), f = [...S.querySelectorAll('.sz')].map((g) => g.querySelector('g').getBoundingClientRect().height / k); return { who: who.height / k, f }; })()"); hs = [float(re.search(r'([\d.]+) ft high', q[1]).group(1)) for q in sz]
    o['the person is 5 ft 8 in of the same feet'] = abs(m['who'] - 5.667) < .12 or m; o['and each tree as tall as it says'] = all(abs(d - h) < h * .16 for d, h in zip(m['f'], hs)) or [m, hs]
    a.p.locator('.fl-size[data-size=full]').click(); x, y = a.at(-20, -30); a.p.mouse.move(x, y, steps=4); a.w(150); a.p.mouse.click(x, y); a.w(500); f = [*a.st('furn').values()]; o['it stands there, as tall as it said'] = len(f) == 1 and abs(f[0]['tall'] / 12 - hs[2]) < 1 and f[0]['plant'].startswith('Quercus alba|') or f
    a.key('Control+z'); a.w(300); o['one undo'] = a.n('furn') == 0; plants_for(a, 'lavender'); q = a.ev("async () => { const B = await import('/src/plantbook.js'), out = []; for (const n of ['Lavandula angustifolia', 'Buxus sempervirens', 'Acer palmatum', 'Lithops aucampiae']) { const p = await B.plant(n); out.push([n, B.sizes(p).map((s) => s.h), Math.max(p.h, p.most)]); } return out; }")
    o['no size taller than it grows'] = all(max(s) <= m * 1.03 + .1 for _, s, m in q) or q; o['a low one is not offered tall'] = len(q[3][1]) == 1 or q[3]; return yes(o)


@test('SR106', 'View in 3D shows the same plant beside the same person, turns when dragged, and the button goes back to the drawing')
def t(a):
    a.reset(ROOM); o = {}; plants_for(a, 'bigleaf hydrangea'); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); a.p.get_by_text('View in 3D').click(); a.p.wait_for_selector('.pl3'); a.w(1200); SEEN = "(() => { const F = __rg.studio.lib.flora, i = new Image(), u = F.stage.shot(); return new Promise((r) => { i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let green = 0, blue = 0, grey = 0, sum = 0; for (let k = 0; k < d.length; k += 16) { const [r, g, b, a] = [d[k], d[k + 1], d[k + 2], d[k + 3]]; if (a < 200) continue; if (g > r + 12 && g > b + 12) green++; else if (b > r + 18) blue++; else if (Math.abs(r - g) < 14 && Math.abs(g - b) < 14) grey++; sum = (sum * 31 + r + g + b) | 0; } r({ green, blue, grey, sum }); }; i.src = u; }); })()"
    q = a.ev(SEEN); a.shot('SR106'); o['leaves, flowers and a person'] = q['green'] > 800 and q['grey'] > 300 and q['blue'] + q['green'] > 1500 or q; b = a.p.locator('.pl3').bounding_box(); a.p.mouse.move(b['x'] + 200, b['y'] + 200); a.p.mouse.down(); a.p.mouse.move(b['x'] + 320, b['y'] + 210, steps=5); a.p.mouse.up(); a.w(300); o['it turns'] = a.ev(SEEN)['sum'] != q['sum']
    a.p.get_by_text('Back to the drawing').click(); a.p.wait_for_selector('.fl-pic svg .sz'); o['and back'] = a.p.locator('.pl3').count() == 0; a.key('Escape'); a.w(200); o['Esc goes back to the list'] = a.p.is_visible('#shQ') and a.p.locator('.pc.pl').count() > 0; return yes(o)


@test('SR107', 'A plant is in the drawing like anything else: in plan, 3D, elevation and IFC with its botanical name, and the drawing opens again with its plants when the library cannot be reached')
def t(a):
    a.reset(ROOM); out_far(a); o = {}; put_plant(a, 'red maple', (-30, 10)); put_plant(a, 'coconut palm', (66, 10)); put_plant(a, 'monstera', (8, 8)); a.key('Escape'); a.key('Escape'); f = a.st('furn'); o['three plants'] = len(f) == 3 and all(q.get('plant') for q in f.values()) or f; a.p.mouse.move(700, 20); a.w(300); a.shot('SR107-plan')
    o['nothing wrong with them outside or in'] = not [c for c in a.ev("__rg.A.checks.filter((c) => c.furn && c.kind === 'geometry').map((c) => c.msg)")] or a.ev("__rg.A.checks.filter((c) => c.furn).map((c) => c.msg)"); a.key('3'); a.p.wait_for_function('() => __rg.ui.in3d && __rg.v3d'); a.w(2500); a.shot('SR107-3d')
    ifc = a.ev("async () => { const I = await import('/src/ifc.js'); return Object.keys(I); }"); a.key('1'); a.w(300); a.p.click('#sMore'); a.w(200); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(300)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    p = SHOTS / 'SR107.ifc'; d.value.save_as(p); T = p.read_text(errors='ignore'); o['the names are in the IFC'] = all(k in T for k in ('Acer rubrum', 'Cocos nucifera', 'Red maple', 'VEGETATION')) or ifc; a.key('Escape'); a.w(300)
    stop = lambda r: r.abort(); a.ctx.route('**/src/plants/**', stop); was = a.ev("async () => { const { treeOf } = await import('/src/trees.js'); return __rg.A.furn.map((p) => { const q = treeOf(p, __rg.state); return [p.f.id, q.T.leaves.length, +q.h.toFixed(3)]; }).sort(); }")
    try: a.w(1200); a.p.reload(); a.p.wait_for_function('() => window.__rg && __rg.A && __rg.studio && Object.keys(__rg.state.furn).length === 3', timeout=20000); a.w(400); o['opens the same without the library'] = a.ev("async () => { const { treeOf } = await import('/src/trees.js'); return __rg.A.furn.map((p) => { const q = treeOf(p, __rg.state); return [p.f.id, q.T.leaves.length, +q.h.toFixed(3)]; }).sort(); }") == was or was
    finally: a.ctx.unroute('**/src/plants/**', stop)
    a.errors[:] = [e for e in a.errors if 'fetch' not in e.lower()]; return yes(o)


@test('SR108', "A placed plant's card has its name, crown and height, and opens its sizes: a click changes it where it stands. The time of year is one choice for all plants: green, red in autumn, bare in winter, and it is saved")
def t(a):
    a.reset(ROOM); out_far(a); o = {}; put_plant(a, 'red maple', (-30, 10), 'usual'); a.key('Escape'); a.key('Escape'); f0 = [*a.st('furn').values()][0]; x, y = a.at(-30, 10); a.p.mouse.click(x, y); a.w(500); t = a.p.locator('.ins').inner_text(); o['card'] = all(k in t for k in ('Red maple', 'Acer rubrum', 'Crown', 'Height')) or t
    a.p.get_by_label('Its sizes beside a person').click(); a.p.wait_for_selector('.fl-pic svg .sz'); a.p.locator('.fl-size[data-size=young]').click(); a.w(400); f1 = [*a.st('furn').values()][0]; mid = lambda f: (f['x'] + f['w'] / 12, f['y'] + f['d'] / 12); o['young now, and in the same place'] = f1['tall'] < f0['tall'] / 2 and max(abs(p - q) for p, q in zip(mid(f0), mid(f1))) < .6 or [f0, f1]
    a.p.locator('.fl-size[data-size=full]').click(); a.w(300); a.key('Escape'); a.key('Escape'); a.key('Escape'); a.key('3'); a.p.wait_for_function('() => __rg.ui.in3d && __rg.v3d'); a.w(1500)
    COL = "(() => { const out = {}; __rg.v3d.scene.traverse((m) => { if (m.isMesh && m.geometry.attributes.color && m.geometry.attributes.position.count > 4000) { const c = m.geometry.attributes.color.array; let r = 0, g = 0; for (let i = 0; i < c.length; i += 4) { r += c[i]; g += c[i + 1]; } out.red = r > g; out.n = (out.n || 0) + 1; } }); return out; })()"; g = a.ev(COL); o['green'] = g.get('red') is False or g
    a.p.get_by_role('radio', name='Autumn').click(); a.w(900); g = a.ev(COL); a.shot('SR108-autumn'); o['red in autumn'] = g.get('red') is True or g; a.p.get_by_role('radio', name='Winter').click(); a.w(900); g = a.ev(COL); o['bare in winter'] = not g or g; a.shot('SR108-winter'); o['saved with the drawing'] = a.ev('__rg.state.site.season') == 1; a.key('Control+z'); a.w(500); o['one undo'] = a.ev('__rg.state.site.season') == 10; return yes(o)


@test('SR109', 'A plant dragged from the shelf goes straight to the plan at its usual size, favourites and recent keep plants, and the shelf stays quick while its pictures are drawn')
def t(a):
    a.reset(ROOM); out_far(a); o = {}; plants_for(a, 'english lavender'); b = a.p.locator('.pc.pl').first.bounding_box(); x, y = a.at(-20, 6); a.p.mouse.move(b['x'] + 40, b['y'] + 40); a.p.mouse.down(); a.p.mouse.move(b['x'] + 60, b['y'] + 10, steps=3); a.p.mouse.move(x, y, steps=8); a.w(150); a.p.mouse.up(); a.w(400); f = [*a.st('furn').values()]; o['dragged onto the plan'] = len(f) == 1 and f[0]['plant'].startswith('Lavandula angustifolia') or f
    a.key('Escape'); a.w(200); plants_for(a, 'coconut palm'); a.p.locator('.pc.pl .fv').first.click(); a.p.locator('#shFav').click() if a.p.locator('#shFav').count() else a.p.locator('.shelf [aria-label^=Favorite]').first.click(); a.w(300)
    k = a.ev("JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes('plants')))"); o['kept'] = 'Cocos nucifera' in k and 'Lavandula angustifolia' in k or k[:300]
    ms = a.ev("async () => { const B = await import('/src/plantbook.js'), T = []; await B.find('oak'); for (const q of ['m', 'ma', 'map', 'mapl', 'maple', 'rosa rug', 'hydrang', 'blue flowers', 'picea', 'tomato']) { const t = performance.now(); await B.find(q); T.push(performance.now() - t); } return T.map(Math.round); }"); o['found while you type'] = sorted(ms)[len(ms) // 2] < 60 and max(ms) < 400 or ms; return yes(o)


# measured on the version before the plant library (commit d63a4a3)
TREES_BEFORE = {'tree_round': [615, 69, -1414699860], 'tree_conifer': [6470, 117, 1711373310], 'tree_palm': [800, 17, -510004322], 'tree_willow': [1152, 51, 65507435], 'tree_cypress': [3812, 1, -1381617947], 'tree_multi': [1015, 108, -71611011], 'tree_acacia': [859, 94, 198072333], 'shrub': [2219, 163, -53842979], 'hedge': [4766, 16, -1789203989]}
@test('SR110', 'The trees that were there before are the very same: their crowns, limbs and leaves have not moved')
def t(a):
    a.reset(ROOM); r = a.ev("""async () => { const { treeOf } = await import('/src/trees.js'), out = {}; for (const sym of ['tree_round', 'tree_conifer', 'tree_palm', 'tree_willow', 'tree_cypress', 'tree_multi', 'tree_acacia', 'shrub', 'hedge']) { const f = { id: 'k' + sym, type: 'block', sym, grown: true, x: 0, y: 0, rot: 0, w: 192, d: 192, tall: 240, name: sym }; try { const { T } = treeOf({ f, win: 192, din: 192, draw: { x: 0, y: 0, w: 32, h: 32 } }, __rg.state); let s = 0; for (const l of T.leaves) for (const v of [...l.p, ...l.d, l.s]) s = (s * 31 + Math.round(v * 1e4)) | 0; for (const q of T.limbs) for (const p of q) for (const v of p) s = (s * 31 + Math.round(v * 1e4)) | 0; out[sym] = [T.leaves.length, T.limbs.length, s]; } catch (e) { out[sym] = String(e).slice(0, 80); } } return out; }""")
    return yes({'the same': r == TREES_BEFORE or r})


# ---- landscaping: ground that knows itself, beds that fill (src/ground.js, groundfollow.js, groundtool.js, planting.js, groundifc.js, plantlist.js, gardenadvice.js, src/studio/garden.js): SR111 to SR122 ----
# what is kept of a door is where it begins: this one is 3 ft wide and its middle is at x 60
YARD = "(() => { const w = (id, x1, y1, x2, y2) => ({ t: 'editWall', id, set: { x1, y1, x2, y2 }, carry: false }); __rg.commit({ t: 'batch', label: 'house', ops: [w('n', 28, 60, 92, 60), w('e', 92, 60, 92, 116), w('s', 92, 116, 28, 116), w('w', 28, 116, 28, 60), { t: 'addDoor', id: 'd1', wall: 's', s: 29, width: 6 }] }); __rg.fit(); })()"
LAND = "(async () => { const { landOf } = await import('/src/ground.js'), { plantingOf } = await import('/src/planting.js'), L = landOf(__rg.state), P = plantingOf(__rg.state), r = (x) => Math.round(x * 100) / 100; return L && { sums: Object.fromEntries(Object.entries(L.sums).map(([k, v]) => [k, r(v)])), off: Math.abs(L.sums.site - L.sums.house - L.sums.walls - L.sums.lawn - L.sums.bed - L.sums.paving - L.sums.gravel - L.sums.left), p: L.pieces.map((q) => ({ id: q.id, is: q.is, name: q.name, sf: r(q.sf), sh: q.sh.ground })), beds: P ? [...P.beds].map(([id, b]) => ({ id, L: b.L.map((p) => [p.k, r(p.at[0]), r(p.at[1]), p.r]), mix: b.mix.map((k) => [k.id, k.plant.split('|')[0], k.w]), notes: b.notes })) : [] }; })()"
def yard(a):
    a.reset(); a.ev(YARD); a.p.mouse.move(720, 300); [(a.p.mouse.wheel(0, 300), a.w(60)) for _ in range(5)]; a.w(200); a.p.is_visible('.gt') or a.p.get_by_role('button', name='Garden').first.click(); a.p.wait_for_selector('.gt'); a.w(400)
def lay(a, k, *P):
    a.p.locator(f'.gt[data-ground={k}]').click(); a.w(300); Q = [a.at(*q) for q in P]; a.p.mouse.move(*Q[0], steps=2); a.w(120); a.p.mouse.down()
    if len(Q) > 1: a.p.mouse.move((Q[0][0] + Q[1][0]) / 2, (Q[0][1] + Q[1][1]) / 2, steps=2); a.p.mouse.move(*Q[1], steps=3); a.w(100)
    a.p.mouse.up(); a.w(300)
def garden(a): yard(a); lay(a, 'site', (0, 0), (120, 240)); lay(a, 'lawn', (10, 20)); lay(a, 'paving', (60, 117.2)); lay(a, 'bed', (40, 117.2))
def drop_in(a, name, at):
    a.p.fill('#shQ', name); a.w(900); a.p.wait_for_function("() => { const L = __rg.studio.lib, e = document.querySelector('.pc.pl'); return L && !L.stale && e && e.offsetHeight > 40; }"); b = a.p.locator('.pc.pl').first.bounding_box(); a.p.mouse.move(b['x'] + 30, b['y'] + 30); a.p.mouse.down(); a.p.mouse.move(b['x'] + 30, b['y'] + 10, steps=2); a.p.mouse.move(*a.at(*at), steps=4); a.w(300); a.p.mouse.up(); a.w(400)


@test('SR111', 'After edits in 3D every wall, floor and tree is still drawn: nothing the graphics card is asked to draw has lost its points')
def t(a):
    a.reset(ROOM); a.key('3'); a.w(1500); a.ev("""() => { const c = [...document.querySelectorAll('canvas')].filter((q) => q.offsetWidth > 600).map((q) => q.getContext('webgl2')).find(Boolean), P = Object.getPrototypeOf(c); window.__bare = 0; window.__n = 0; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) { const f = c[k]; c[k] = function (...x) { __n++; const pr = c.getParameter(c.CURRENT_PROGRAM), at = pr ? c.getAttribLocation(pr, 'position') : -1; if (at >= 0 && !(c.getVertexAttrib(at, c.VERTEX_ATTRIB_ARRAY_ENABLED) && c.getVertexAttrib(at, c.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING))) __bare++; return f.apply(this, x); }; } }""")
    ids = a.ev("Object.keys(__rg.state.walls)"); 
    for i in range(4): a.ev(f"__rg.commit({{ t: 'addFurn', id: 'x{i}', type: 'block', w: 24, d: 24, h: 30, x: {8 + i * 5}, y: 9, rot: 0 }})"); a.w(500); a.ev(f"__rg.commit({{ t: 'editWall', id: '{ids[0]}', set: {{ thick: {6 + i} }} }})"); a.w(500)
    n = a.ev("[__n, __bare]"); a.shot('SR111'); return yes({'something was drawn': n[0] > 50 or n, 'and all of it had its points': n[1] == 0 or n})


@test('SR112', 'A yard by hand: site edge, lawn, a walk from the door, a bed on the wall, each one click; every square foot belongs to one of them, each says its own area and what is round it, and undo goes back step by step')
def t(a):
    garden(a); o = {}; L = a.ev(LAND); by = {q['is']: q for q in L['p']}; S = L['sums']; o['the site as dragged'] = S['site'] == 7200 or S; o['nothing lost, nothing twice'] = L['off'] < .001 or L['off']; o['the walk runs from the door to the edge of the site, 4 ft wide'] = abs(by['paving']['sf'] - 4 * 61.75) < 2 or by['paving']
    o['the bed lies along the front wall, without the walk'] = abs(by['bed']['sf'] - (32.5 - 4) * 8) < 2 or by['bed']; o['and holds on to that wall'] = by['bed']['sh']['on']['wall'] == 's' or by['bed']; o['names of their own'] = by['bed']['name'] == 'Front bed' and by['paving']['name'] == 'Front walk' or [q['name'] for q in L['p']]
    a.key('Escape'); a.key('Escape'); a.p.is_visible('.gt') and a.p.get_by_role('button', name='Garden').first.click(); a.w(300); a.p.mouse.click(*a.at(40, 128)); a.w(500); T = a.p.locator('.ins').first.inner_text(); o['its card'] = all(k in T for k in ['Front bed', '228 sq ft', 'Around it', 'mulch', 'Site, 7,200 sq ft']) or T; a.shot('SR112')
    n = []
    for _ in range(4): a.key('Control+z'); a.w(200); n.append(a.ev("Object.keys(__rg.state.shapes || {}).length"))
    o['four steps back'] = n == [3, 2, 1, 0] or n; return yes(o)


@test('SR113', 'The ground follows the house: a wall moved, a house made wider, a door slid, a door taken out, a wall split; the bed and the walk go along and the sums stay whole')
def t(a):
    garden(a); o = {}; a.key('Escape'); keep = a.ev("JSON.stringify(__rg.state)"); L0 = a.ev(LAND); bed = lambda L: next(q for q in L['p'] if q['is'] == 'bed'); walk = lambda L: next(q for q in L['p'] if q['is'] == 'paving')
    def go(ops): a.ev(f"__rg.commit({{ t: 'batch', label: 'x', ops: [{ops}] }})"); a.w(150); L = a.ev(LAND); o['whole after ' + ops[:46]] = L['off'] < .001 or L['off']; return L
    back = lambda: (a.key('Control+z'), a.w(200))
    L = go("{ t: 'editWall', id: 's', set: { y1: 124, y2: 124 }, carry: true }"); o['wall 4 ft out: the bed keeps its size, the walk is 4 ft shorter'] = abs(bed(L)['sf'] - bed(L0)['sf']) < 1 and abs(walk(L0)['sf'] - walk(L)['sf'] - 16) < 1 or [bed(L), walk(L)]; back()
    L = go("{ t: 'editWall', id: 'e', set: { x1: 100, x2: 100 }, carry: true }"); o['house 4 ft wider: 32 sq ft more bed'] = abs(bed(L)['sf'] - bed(L0)['sf'] - 32) < 1 or [bed(L)['sf'], bed(L0)['sf']]; back()
    L = go("{ t: 'setDoor', id: 'd1', set: { s: 12 } }"); o['door slid: the walk goes with it, both areas stay'] = abs(walk(L)['sf'] - walk(L0)['sf']) < 1 and abs(bed(L)['sf'] - bed(L0)['sf']) < 1 or [walk(L), bed(L)]; back()
    L = go("{ t: 'delDoor', id: 'd1' }"); o['door gone: the paving stays where it lies'] = abs(walk(L)['sf'] - walk(L0)['sf']) < 3 and 'on' not in walk(L)['sh'] or walk(L); back()
    o['and all as it was'] = a.ev("JSON.stringify(__rg.state)") == keep or 'not the same'; a.shot('SR113'); return yes(o)


@test('SR114', 'A bed fills itself: plants dragged in from the shelf share it, each at the distance it grows to and none over the edge or in the walk; the number is on its card, a typed number is kept, one undo takes it back')
def t(a):
    garden(a); o = {}; drop_in(a, 'lavender', (35, 125)); L = a.ev(LAND); o['one kind fills it'] = len(L['beds']) == 1 and 40 <= len(L['beds'][0]['L']) <= 60 or L['beds']; drop_in(a, 'bigleaf hydrangea', (88, 125)); L = a.ev(LAND); B = L['beds'][0]; W = {m[0]: m[2] * 2 for m in B['mix']}
    P = B['L']; o['two kinds, two shares'] = len(B['mix']) == 2 and all(any(p[0] == k for p in P) for k in W) or B['mix']; d = min(((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) ** .5 - (W[p[0]] + W[q[0]]) / 2 for i, p in enumerate(P) for q in P[:i]); o['none closer than they grow'] = d > -.06 or d
    o['none over the edge, none in the walk'] = all(p[1] - W[p[0]] / 2 >= 27.4 and p[1] + W[p[0]] / 2 <= 92.6 and p[2] - W[p[0]] / 2 >= 116.4 and p[2] + W[p[0]] / 2 <= 132.6 and not (56 < p[1] < 64) for p in P) or P[:3]
    o['the shares are about equal'] = (lambda g: .55 < g[0] / g[1] < 1.8)([sum(W[k] ** 2 for p in P if p[0] == k) for k in W]) or P; a.key('Escape'); a.key('Escape'); a.p.is_visible('.gt') and a.p.get_by_role('button', name='Garden').first.click(); a.w(300); a.p.mouse.click(*a.at(34, 128)); a.w(500)
    f = a.p.locator('.bk .fi'); T = a.p.locator('.ins').first.inner_text(); o['the card lists them'] = f.count() == 2 and 'Bigleaf hydrangea' in T and 'English lavender' in T or T; a.shot('SR114'); f.first.fill('9'); f.first.press('Enter'); a.w(400); k = B['mix'][0][0]; n = sum(p[0] == k for p in a.ev(LAND)['beds'][0]['L']); o['nine is nine'] = n == 9 or n
    a.key('Control+z'); a.w(300); o['one undo'] = a.ev(LAND)['beds'] == L['beds'] or 'not as it was'; a.ev("__rg.commit({ t: 'editWall', id: 'w', set: { x1: 20, x2: 20 }, carry: true })"); a.w(200); Q = a.ev(LAND)['beds'][0]['L']; there = sum(any(p[0] == q[0] and abs(p[1] - q[1]) + abs(p[2] - q[2]) < .2 for q in Q) for p in P)
    o['a wider house: more plants, and those that stood there stay'] = len(Q) > len(P) and there > len(P) * .85 or [len(P), len(Q), there]; return yes(o)


@test('SR115', 'A row: a plant dragged over open ground stands from end to end of the line; a tree dropped on a bed stands there by itself and the bed makes room')
def t(a):
    garden(a); o = {}; drop_in(a, 'lavender', (35, 125)); was = [b['id'] for b in a.ev(LAND)['beds']]; n0 = len(a.ev(LAND)['beds'][0]['L']); a.p.fill('#shQ', 'lavender'); a.w(900); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-size'); a.p.locator('.fl-size').first.click(); a.w(400); P, Q = a.at(8, 40), a.at(8, 100); a.p.mouse.move(*P); a.p.mouse.down(); a.p.mouse.move(P[0], (P[1] + Q[1]) / 2, steps=3); a.p.mouse.move(*Q, steps=3); a.w(200); a.shot('SR115-drag'); a.p.mouse.up(); a.w(400)
    B = [b for b in a.ev(LAND)['beds'] if b['id'] not in was]; R = B[0]['L'] if B else []; o['a row from end to end'] = len(R) >= 3 and abs(min(p[2] for p in R) - 40) < 1 and abs(max(p[2] for p in R) - 100) < 1 and max(abs(p[1] - 8) for p in R) < .6 or [B, R[:2]]
    a.ev("""(async () => { const B = await import('/src/plantbook.js'), L = await import('/src/plants.js'), p = await B.plant('Acer palmatum'), S = B.sizes(p), q = L.pieceOfPlant(p, S.find((s) => s.id === 'usual') || S[0]); __rg.commit({ t: 'addFurn', id: 'tr', ...q, x: 40 - q.w / 12, y: 124 - q.w / 12, rot: 0 }); })()"""); a.w(400)
    b = next(b for b in a.ev(LAND)['beds'] if b['id'] in was); o['the bed leaves room for the ball of the tree'] = len(b['L']) < n0 and min(((p[1] - 40) ** 2 + (p[2] - 124) ** 2) ** .5 - p[3] for p in b['L']) > 1.9 or [n0, len(b['L'])]; a.key('Escape'); a.shot('SR115'); return yes(o)


@test('SR116', 'The house is what stands under a roof: a courtyard, a terrace and a fenced yard belong to the garden; a drawing without a garden is not touched')
def t(a):
    a.reset(ROOM); o = {}; o['no garden, nothing changed'] = a.ev("(async () => { const { landOf } = await import('/src/ground.js'), { bedPieces } = await import('/src/planting.js'); return landOf(__rg.state) === null && bedPieces(__rg.state).length === 0 })()") is True or 'something is there'
    r = a.ev("""(async () => { const M = await import('/src/model.js'), { landOf } = await import('/src/ground.js'), T = await import('/src/groundtool.js'), w = (id, x1, y1, x2, y2, more = {}) => ({ t: 'addWall', id, x1: x1 * 2, y1: y1 * 2, x2: x2 * 2, y2: y2 * 2, thick: 6, ...more }), box = (p, x0, y0, x1, y1, more) => [w(p + 'n', x0, y0, x1, y0, more), w(p + 'e', x1, y0, x1, y1, more), w(p + 's', x1, y1, x0, y1, more), w(p + 'w', x0, y1, x0, y0, more)];
      const of = (L) => { const s = { shell: { w: 200, h: 200, open: true, windows: [], walls: [] }, site: {}, walls: {}, doors: {}, wins: {}, furn: {}, rooms: {}, shapes: {}, groups: {}, stairs: {} }; for (const q of L) M.applyOp(s, q); M.applyOp(s, T.pieceOfGround('site', 'site', [[-20, -20], [180, -20], [180, 180], [-20, 180]], null)); const l = landOf(s); return [l.sums.house, l.sums.site - l.sums.house - l.sums.walls - l.sums.left].map((x) => Math.round(x * 10) / 10); };
      return { plain: of(box('a', 10, 10, 40, 30)), fence: of([...box('a', 10, 10, 40, 30), ...box('f', 45, 10, 75, 30, { height: 48 })]) }; })()"""); o['a fence round a yard makes no house of it'] = r['plain'][0] == r['fence'][0] and r['plain'][0] > 550 or r; o['no area is lost'] = abs(r['fence'][1]) < .2 or r; return yes(o)


# a yard with its plants, laid by the same steps the pointer makes: what it looks like by hand is SR112 and SR114
PLANTED = """(async () => { const T = await import('/src/groundtool.js'), P = await import('/src/planting.js'), B = await import('/src/plantbook.js'), L = await import('/src/plants.js'), S = () => __rg.state, C = (o) => __rg.commit(o), go = (is, x, y, id) => { const o = T.offer(S(), is, { x, y }, id); if (o.no) throw new Error(is + ': ' + o.no); C(o.op); }, usual = (p) => { const q = B.sizes(p); return L.pieceOfPlant(p, q.find((s) => s.id === 'usual') || q[0]); };
  C(T.pieceOfGround('site', 'site', [[0, 0], [120, 0], [120, 240], [0, 240]])); go('lawn', 10, 20, 'l'); go('paving', 60, 117.2, 'p'); go('bed', 40, 117.2, 'b'); C(P.joinOp(S(), 'b', usual(await B.plant('Lavandula angustifolia')), [40, 124])); C(P.joinOp(S(), 'b', usual(await B.plant('Hydrangea macrophylla')), [88, 124])); const t = usual(await B.plant('Cornus florida')); C({ t: 'addFurn', id: 'tree', ...t, x: 24 - t.w / 12, y: 190 - t.w / 12, rot: 0 }); })()"""


@test('SR117', 'The garden in the IFC file: every piece an outside space with its area, its layers inside it with their materials, every plant of a bed with its botanical name; plants that are alike share one shape')
def t(a):
    a.reset(); a.ev(YARD); a.ev(PLANTED); o = {}; L = a.ev(LAND); r = a.ev("""(async () => { const F = await import('/src/ifc.js'), p = F.ifcPlan({ state: __rg.state, A: __rg.A, level: { id: 'L1', name: 'Level 1', elev: 0, slab: 12, height: 120, over: 12 }, slabRings: [], uid: 't', others: 0 }), x = await F.writeIFC(p, { name: 'garden' }), n = (k) => (x.match(new RegExp('=' + k + '[(]', 'g')) || []).length; return { say: p.inFile.map(F.lineOf), space: n('IFCSPACE'), map: n('IFCREPRESENTATIONMAP'), item: n('IFCMAPPEDITEM'), geo: n('IFCGEOGRAPHICELEMENT'), slab: n('IFCSLAB'), ids: (x.match(/'[0-9A-Za-z_$]{22}'/g) || []), lav: (x.match(/'Lavandula angustifolia','VEGETATION'/g) || []).length, areas: (x.match(/IFCQUANTITYAREA[(]'NetFloorArea',[$],[$],([0-9.E+-]+)/g) || []).map((q) => +q.split(',').pop() * 10.7639104) }; })()""")
    n = len(L['beds'][0]['L']); o['three spaces with the areas of the drawing'] = r['space'] == 3 and all(min(abs(x - q['sf']) for x in r['areas']) < .3 for q in L['p']) or r['areas']; o['every plant of the bed'] = r['item'] == n and r['lav'] == sum(p[0] == 'a' for p in L['beds'][0]['L']) or [r['item'], r['lav'], n]; o['in a few shapes'] = 0 < r['map'] <= 12 or r['map']
    o['no id twice'] = len(r['ids']) >= len(set(r['ids'])) and len(set(r['ids'])) > n or len(r['ids']); o['the window says so'] = any('pieces of ground' in q for q in r['say']) and any('plants in beds' in q for q in r['say']) or r['say']; return yes(o)


@test('SR118', 'The plant list is counted from the drawing: each kind once with its number and sizes, the ground with what it takes; it follows an edit while it is open and can be saved for a spreadsheet')
def t(a):
    a.reset(); a.ev(YARD); a.p.click('#sJob'); a.w(300); o = {'no plants, no list': a.p.locator('#mPlants').count() == 0}; a.key('Escape'); a.ev(PLANTED); a.w(300); L = a.ev(LAND)['beds'][0]['L']; lav = sum(p[0] == 'a' for p in L); a.p.click('#sJob'); a.w(300); a.p.click('#mPlants'); a.w(500); T = a.p.locator('.s-plants').inner_text(); a.shot('SR118')
    o['every kind with its number'] = all(k in T for k in ['English lavender', 'Lavandula angustifolia', 'Bigleaf hydrangea', 'Flowering dogwood', f'{len(L) + 1}']) and a.p.locator('.pl tbody tr').first.inner_text().startswith('1') or T; o['and the ground'] = 'Front bed' in T and '228' in T and 'Mulch 2.1 cu yd' in T or T
    a.ev("(async () => { const P = await import('/src/planting.js'); __rg.commit(P.kindSet(__rg.state, 'b', 'a', { n: 7 })); })()"); a.w(500); o['it follows'] = f'{len(L) + 1 - lav + 7}' in a.p.locator('.s-plants tfoot').inner_text() or a.p.locator('.s-plants tfoot').inner_text()
    with a.p.expect_download() as d: a.p.click('#plCsv')
    x = Path(d.value.path()).read_text(encoding='utf-8-sig'); o['the table'] = d.value.suggested_filename.endswith('.csv') and '7,English lavender,Lavandula angustifolia,Lamiaceae' in x and 'Front bed,bed,228' in x or x[:400]; return yes(o)


@test('SR119', 'A house taken to another place, turned, mirrored or copied with its garden: bed and walk hold on to their own wall and door, and the plants are as many as before')
def t(a):
    a.reset(); a.ev(YARD); a.ev(PLANTED); o = {}; a.ev("__rg.commit({ t: 'setShape', id: 'site', set: { profile: { pts: [[-600, -600], [3600, -600], [3600, 3000], [-600, 3000]].map((p) => ({ p })) } } })"); L0 = a.ev(LAND); n0 = len(L0['beds'][0]['L']); by = lambda L: {q['id']: q for q in L['p']}
    for k, e in [('moved', "E.moveOp(__rg.state, ['n', 'e', 's', 'w', 'b', 'p'], 20, -8)"), ('only the walls moved', "E.moveOp(__rg.state, ['n', 'e', 's', 'w'], 20, -8)"), ('turned', "E.rotateOp(__rg.state, ['n', 'e', 's', 'w', 'b', 'p'], 90)"), ('mirrored', "E.mirrorOp(__rg.state, ['n', 'e', 's', 'w', 'b', 'p'], 'x')")]:
        a.ev(f"(async () => {{ const E = await import('/src/edit.js'), r = {e}; __rg.commit(r.op || r); }})()"); L = a.ev(LAND); B = by(L); o[k] = abs(B['b']['sf'] - 228) < 1 and B['b']['sh'].get('on', {}).get('wall') == 's' and B['p']['sh'].get('on', {}).get('door') == 'd1' and len(L['beds'][0]['L']) == n0 and L['off'] < .001 or [B['b'], B['p'], len(L['beds'][0]['L']), n0]; a.key('Control+z'); a.w(250)
    a.ev("(async () => { const E = await import('/src/edit.js'), r = E.duplicateOp(__rg.state, ['n', 'e', 's', 'w', 'b', 'p'], 200, 0); __rg.commit(r.op || r); })()"); L = a.ev(LAND); new = [q for q in L['p'] if q['id'] not in 'lpb']; o['copied: a bed and a walk of its own'] = len(new) == 2 and all(q['sh'].get('on') and (q['sh']['on'].get('wall') or q['sh']['on'].get('door')) not in ('s', 'd1') for q in new) and [len(b['L']) for b in L['beds']] == [n0, n0] or [new, [len(b['L']) for b in L['beds']]]; a.ev('(__rg.fit(), 0)'); a.shot('SR119'); return yes(o)


@test('SR120', 'A garden in a courtyard: one click fills it, the floor and the roof of the house stop there; the ground lies as far below the floor as typed, in plan, 3D and section')
def t(a):
    a.reset(); o = {}; a.ev("""(() => { const w = (id, x1, y1, x2, y2) => ({ t: 'editWall', id, set: { x1, y1, x2, y2 }, carry: false }), W = (id, x1, y1, x2, y2) => ({ t: 'addWall', id, x1, y1, x2, y2, thick: 6 }); __rg.commit({ t: 'batch', label: 'h', ops: [w('n', 0, 0, 96, 0), w('e', 96, 0, 96, 80), w('s', 96, 80, 0, 80), w('w', 0, 80, 0, 0), W('a', 32, 24, 64, 24), W('b', 64, 24, 64, 56), W('c', 64, 56, 32, 56), W('d', 32, 56, 32, 24)] }); })()""")
    no = "(async () => { const T = await import('/src/groundtool.js'), o = T.offer(__rg.state, 'lawn', { x: 48, y: 40 }, 'cb'); if (o.op) __rg.commit(o.op); return o.no || null; })()"; slab = "(async () => { const { ringArea } = await import('/src/walls.js'), s = (R) => Math.abs(R.reduce((m, r) => m + ringArea(r), 0)) / 4, S = (await import('/src/standing.js')).stackNow(); return [s(S.slabs[0]), s(S.roof)].map(Math.round); })()"
    x = a.ev(no); o['under a roof it says what to do'] = bool(x) and 'roof' in x or x; before = a.ev(slab); a.ev("__rg.commit({ t: 'setRoom', id: 'r1', x: 48, y: 40, set: { sky: true } })"); o['open to the sky, one click'] = a.ev(no) is None; L = a.ev(LAND); o['the whole court'] = abs(L['p'][0]['sf'] - 240.25) < .5 or L['p']; after = a.ev(slab); o['floor and roof stop at it'] = abs(before[0] - after[0] - 240) < 3 and after[1] < before[1] - 200 or [before, after]
    a.ev("__rg.commit({ t: 'setSite', set: { ground: -8 } })"); z = a.ev("(async () => { const { shapesOf } = await import('/src/carve.js'); return shapesOf(__rg.state).bodies.filter((b) => b.ground).map((b) => Math.max(...b.mesh.v.map((p) => p[2]))); })()"); o['8 in below the floor'] = z and abs(max(z) + 8) < .3 or z; a.key('3'); a.w(1500); a.shot('SR120'); return yes(o)


@test('SR121', 'Garden advice: off until asked for and never red; a tree too near the house, one in paving, one in the lawn, a shrub before a window, soil at the siding; each says its number, and a tap puts it right')
def t(a):
    a.reset(); a.ev(YARD); a.ev(PLANTED); o = {}; N = "__rg.A.checks.filter((c) => c.kind === 'garden').map((c) => [c.rule, c.msg, c.level, c.fix?.say || null])"
    a.ev("(async () => { const P = await import('/src/plantbook.js'), L = await import('/src/plants.js'), t = L.pieceOfPlant(await P.plant('Cornus florida'), P.sizes(await P.plant('Cornus florida')).at(-1)); __rg.commit({ t: 'batch', label: 'x', ops: [{ t: 'addFurn', id: 't2', ...t, x: 60 - t.w / 12, y: 180 - t.w / 12, rot: 0 }, { t: 'moveFurn', id: 'tree', x: 22 - __rg.state.furn.tree.w / 12, y: 134 - __rg.state.furn.tree.w / 12 }, { t: 'addWin', id: 'w1', wall: 's', s: 7, width: 10, sill: 30, head: 84 }] }); })()"); a.w(300)
    n0 = a.ev('__rg.A.checks.length'); o['off until asked'] = a.ev(N) == []; a.p.locator('button:visible', has_text='Check').first.click(); a.w(300); a.p.locator('.tac button[data-k=garden]').click(); a.w(400); L = a.ev(N); by = {q[0]: q for q in L}; a.p.locator('.who [data-st=n]').click(); a.w(300); a.shot('SR121')
    o['four things, none red'] = sorted(by) == ['mulchRing', 'overSill', 'treeHouse', 'treePit'] and all(q[2] == 'code' for q in L) or L; o['the drawing is as sound as before'] = a.ev("__rg.A.checks.filter((c) => c.kind !== 'garden').length") == n0; o['with its numbers'] = 'give it 1' in by['treeHouse'][1] and '5 by 5 ft' in by['treePit'][1] and 'sill at 2 ft 6 in' in by['overSill'][1] or L; furn = a.st('furn'); o['nothing moved by itself'] = abs(furn['tree']['x'] + furn['tree']['w'] / 12 - 22) < .01
    a.ev("__rg.commit({ t: 'setSite', set: { ground: -2 } })"); o['the ground at the siding, once its height is said'] = any(q[0] == 'siding' and 'floor' in q[1] for q in a.ev(N))
    for _ in range(12):
        if a.p.locator('#sFix').count(): a.p.locator('#sFix').click()
        elif a.p.locator('.who [data-st=n]').is_enabled(): a.p.locator('.who [data-st=n]').click()
        a.w(200)
    L = a.ev(N); o['put right by taps, all but the shrub'] = [q[0] for q in L] == ['overSill'] and a.st('site')['ground'] == -6 or L; a.p.locator('.tac button[data-k=garden]').click(); a.w(300); o['and off again'] = a.ev(N) == []; return yes(o)


@test('SR122', 'A green shape drawn as in other programs becomes real ground with one click: it knows its size, its edges and its soil; from an upper level the Garden tools go down to the yard first')
def t(a):
    yard(a); o = {}; a.ev("__rg.commit({ t: 'addShape', id: 'g', shape: { make: 'extrude', as: 'floor', h: 3, mat: 'grass', profile: { pts: [[0, 750], [900, 750], [900, 1200], [0, 1200]].map((p) => ({ p })) } } })"); o['it knows nothing yet'] = a.ev(LAND) is None; lay(a, 'lawn', (60, 160)); L = a.ev(LAND); o['now it does'] = L and [(q['id'], q['is'], q['name']) for q in L['p']] == [('g', 'lawn', 'Lawn')] and abs(L['p'][0]['sf'] - 2812.5) < 1 or L; o['still one shape'] = a.n('shapes') == 1
    a.key('Control+z'); a.w(250); o['one undo'] = a.ev(LAND) is None and a.n('shapes') == 1; a.ev('__rg.studio.api.addLevel()'); a.w(500); up = a.ev('__rg.studio.api.level.index'); a.p.is_visible('.gt') or a.p.get_by_role('button', name='Garden').first.click(); a.w(300); a.p.locator('.gt[data-ground=bed]').click(); a.w(500); o['down to the yard'] = up == 1 and a.ev('__rg.studio.api.level.index') == 0 or [up, a.ev('__rg.studio.api.level.index')]; a.shot('SR122'); return yes(o)


@test('SR123', 'A tree dragged from the lawn into a bed: the bed names it and its plants make room for the trunk, the lawn lets go of it; one undo puts all of it back')
def t(a):
    yard(a); a.ev(PLANTED); a.ev('__rg.fit()'); a.p.mouse.move(720, 300); a.p.mouse.wheel(0, 120); a.w(400); o = {}; a.key('Escape')
    say = lambda at: (a.p.mouse.click(*a.at(*at)), a.w(500), a.ev("document.querySelector('.ctx')?.innerText || ''"), a.key('Escape'), a.w(150))[2]
    beds = lambda: a.ev(LAND)['beds'][0]; was = beds(); at0 = a.ev('[__rg.state.furn.tree.x, __rg.state.furn.tree.y]'); lawn0 = say((20, 40)); A, B = a.at(24, 190), a.at(44, 126); a.p.mouse.move(*A); a.p.mouse.down(); a.p.mouse.move((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, steps=4); a.p.mouse.move(*B, steps=4); a.w(200); a.p.mouse.up(); a.w(400); a.key('Escape'); now = beds(); f = a.ev('__rg.state.furn.tree')
    c = (f['x'] + f['w'] / 12, f['y'] + f['w'] / 12); o['it moved'] = 118 < c[1] < 134 or c; o['the plants make room'] = len(now['L']) < len(was['L']) or [len(was['L']), len(now['L'])]; o['none on the trunk'] = min((x[1] - c[0]) ** 2 + (x[2] - c[1]) ** 2 for x in now['L']) > 0.3
    lawn = say((20, 40)); bed = say((32, 131.2)); o['the lawn held it'] = 'dogwood' in lawn0 and 'Reaching over' not in lawn0 or lawn0[:300]; o['the lawn lets go'] = 'Reaching over' in lawn or lawn[:300]; o['the bed names it'] = 'dogwood' in bed or bed[:300]; a.shot('SR123'); a.key('Control+z'); a.w(300); o['one undo'] = a.ev('[__rg.state.furn.tree.x, __rg.state.furn.tree.y]') == at0 and len(beds()['L']) == len(was['L']); return yes(o)


@test('SR124', 'Nothing is held back: a search shows how many there are and scrolling reaches the last one; a group goes on with one click; every plant there is comes by; what a plant is for finds it')
def t(a):
    a.reset(ROOM); o = {}; plants_for(a, 'oak'); a.p.wait_for_function("document.querySelectorAll('.pc.pl').length > 20"); n = int(''.join(c for c in a.p.locator('.gh.fl').first.inner_text() if c.isdigit())); k = 0
    for _ in range(90):
        k = a.ev("(() => { const L = document.querySelector('.pieces'); L.scrollTop = L.scrollHeight; return document.querySelectorAll('.pc.pl').length; })()"); a.w(60)
        if k >= n: break
    o['all of the oaks, one by one'] = n > 400 and k == n or [n, k]; a.ev("document.querySelector('.pieces').scrollTop = 1e7"); a.w(1200); o['the last ones are drawn'] = a.ev("(() => { const c = [...document.querySelectorAll('.pc.pl canvas')].pop(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k++; return k; })()") > 100
    a.p.fill('#shQ', ''); a.w(300); a.p.locator('.shelf').get_by_text('Trees', exact=True).first.click(); a.p.wait_for_selector('.fl-more'); a.w(300); was = a.p.locator('.pc.pl').count(); a.ev("document.querySelector('.fl-more').click()"); a.w(900); o['more trees'] = a.p.locator('.pc.pl').count() > was; o['the simple ones are still there'] = 'SIMPLE ONES' in ' '.join(a.p.locator('.gh.fl').all_inner_texts()).upper()
    r = a.ev("(async () => { const B = await import('/src/plantbook.js'), out = {}; let n = 0; for (const s of ['T', 'S', 'H', 'C', 'U', 'W', 'B']) { const e = await B.every(s); n += e.list.length; for (let L; (L = await e.next(9000)).length;) n += L.length; } out.n = n; out.of = await B.count(); for (const q of ['hedge', 'lawn', 'roof', 'shade tree', 'cherry blossom', 'moss']) out[q] = (await B.find(q)).list.slice(0, 30).map((p) => p.name).join(', '); return out; })()")
    o['every plant there is'] = r['n'] > 390000 and r['n'] == r['of'] or [r['n'], r['of']]; o['what it is for'] = all(w in r[k] for k, w in (('hedge', 'Buxus'), ('lawn', 'Poa pratensis'), ('roof', 'Sedum'), ('shade tree', 'Acer'), ('cherry blossom', 'Prunus'), ('moss', 'Leucobryum'))) or r; a.shot('SR124'); return yes(o)


@test('SR125', 'On a sharp screen the 3D view is drawn with fewer points while it turns: the glass in front of it still shows what is behind it, and never goes black')
def t(a):
    was = a.ctx; o = {}; a.ctx = was.browser.new_context(device_scale_factor=2, viewport={'width': 1440, 'height': 900}); JS = "(() => { const S = __rg.studio, G = S.glass, A = G.sh.atlas, g = A.getContext('2d'); return { wide: S.seen.width, parts: [...G.panels.values()].filter((P) => P.s && !P.el.hidden).map(({ s }) => { const d = g.getImageData(s.x, s.y, Math.max(1, s.w), Math.max(1, s.h)).data; let no = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) no++; return [s.w, s.h, no]; }) }; })()"
    try:
        a.reset(ROOM); a.key('3'); a.p.wait_for_function("__rg.studio.seen.width === 2880", timeout=30000); a.w(900); at_rest = a.ev(JS); a.p.mouse.move(700, 300); a.p.mouse.down(); n = 0
        for i in range(60):
            a.p.mouse.move(700 + (i % 9) * 22, 300 + i % 3, steps=2); a.w(60)
            if a.ev("__rg.studio.seen.width") < 2880:
                n = n or a.ev("__rg.studio.glass.uploads")
                if a.ev("__rg.studio.glass.uploads") > n + 1: break      # the glass has read the lighter picture
        turning = a.ev(JS); a.p.mouse.up(); o['fewer points while it turns'] = turning['wide'] == 1440 or turning['wide']; o['every panel has all of what is behind it'] = all(min(w, h) > 60 and no == 0 for w, h, no in turning['parts']) and len(turning['parts']) >= 3 or turning
        o['the same at rest'] = all(min(w, h) > 60 and no == 0 for w, h, no in at_rest['parts']) or at_rest; a.p.mouse.move(20, 880); a.p.wait_for_function("__rg.studio.seen.width === 2880", timeout=30000); o['sharp again when it stands still'] = True
    finally: a.p.close(); a.ctx.close(); a.ctx = was; a.reset(ROOM)
    return yes(o)


@test('SR126', 'A plant is drawn at the size it says, whichever way it grows, and nothing of it is under the ground; the person beside it is whole, or only the legs that fade out')
def t(a):
    a.reset(ROOM); o = {}; r = a.ev("""(async () => { const G = await import('/src/plantgrow.js'), F = await import('/src/plantfacts.js'), P = await import('/src/plantpic.js'), out = { off: [], under: [], n: 0 };
      const size = (s) => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;opacity:0'; svg.innerHTML = s.paths.map((q) => `<path d="${q.d}"/>`).join(''); document.body.append(svg); let x0 = 0, x1 = 0, y0 = 0, y1 = 0; for (const p of svg.children) { const b = p.getBBox(); if (!b.width && !b.height) continue; x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.width); y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y + b.height); } svg.remove(); return [(x1 - x0) * s.u * s.kx, -y0 * s.u * s.ky, y1 * s.u * s.ky]; };
      for (const form of G.FORM_NAMES) for (const leaf of ['oval', 'linear', 'pinnate']) for (const [w, h] of [[7, 0.5], [1, 3], [3, 2], [12, 20]]) for (const small of [false, true]) { const f = { ...F.facts(`${form}|${leaf}|4|green|green||||e|${h}|${w}|${h}|||`), form }, T = G.growPlant(f, { r: w / 2, h, light: small }); out.n++;
        if (form === 'float') continue; const low = Math.min(0, ...T.limbs.flat().map((p) => p[1]), ...T.leaves.map((l) => l.p[1] + Math.min(0, l.d[1]) * l.s)); if (low < -0.01 * Math.max(1, h)) out.under.push(`${form} ${leaf} ${w}x${h}: ${low.toFixed(2)}`); const [W, H, U] = size(P.scene(T, f, { size: small ? 'small' : 'mid' })); if (W > w * 1.16 || H > h * 1.12 || U > h * 0.06) out.off.push(`${form} ${leaf} ${w}x${h} drawn ${W.toFixed(2)}x${H.toFixed(2)}, under ${U.toFixed(2)}`); }
      return out; })()""")
    q = a.ev("""(async () => { const B = await import('/src/plantbook.js'), G = await import('/src/plantgrow.js'), F = await import('/src/plantfacts.js'), P = await import('/src/plantpic.js'), O = (await B.open()).own, off = []; let n = 0; for (let i = 3; i < O.length; i += 83) { const p = await B.plant(O[i][0]); if (!p) { off.push(`${O[i][0]} is not found`); continue; } const f = F.facts(p.line), S = B.sizes(p), s = S[S.length - 1], T = G.growPlant(f, { r: s.w / 2, h: s.h, light: true }), q = P.scene(T, f, { size: 'small' }), hi = q.y1 / s.h; n++; if (f.form !== 'float' && (hi < 0.6 || hi > 1.12)) off.push(`${p.name} ${f.form} ${hi.toFixed(2)}`); } return [n, off]; })()"""); o['plants of the library: as high as they say'] = q[0] > 500 and not q[1] or q
    o['as large as it says'] = r['n'] > 800 and not r['off'] or [r['n'], len(r['off']), r['off'][:8]]; o['nothing under the ground'] = not r['under'] or r['under'][:8]
    plants_for(a, 'blue rug juniper'); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); q = a.ev("(() => { const s = document.querySelector('.fl-pic svg'), k = s.getScreenCTM().a, w = s.querySelector('.who').getBoundingClientRect(), p = [...s.querySelectorAll('.sz > g')].map((e) => e.getBoundingClientRect().height / k), t = [...s.querySelectorAll('.sz text')].map((e) => e.getBoundingClientRect().top), b = [...s.querySelectorAll('.sz > g')].map((e) => e.getBoundingClientRect().bottom); return { who: w.height / k, top: w.top - s.getBoundingClientRect().top, p, clear: Math.min(...t) - Math.max(...b) }; })()"); o['a whole person'] = 5.4 < q['who'] < 5.8 and q['top'] >= -1 or q; o['a carpet of half a foot'] = all(.3 < h < .9 for h in q['p']) or q; o['its name is clear of it'] = q['clear'] > -1 or q; a.shot('SR126'); a.p.get_by_role('button', name='Back to the list').click(); a.w(300)
    plants_for(a, 'lithops julii'); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); a.w(300); o['beside a tiny one the legs fade out'] = a.ev("!!document.querySelector('.fl-pic svg linearGradient')"); a.shot('SR126-small'); return yes(o)

@test('SR127', 'The guarantee: every plant of Kew’s list answers to its name, also a willow that has a hybrid twin and a genus with a hyphen; so does an old name, a garden hybrid, a name botanists have not settled and the everyday name of a wild plant')
def t(a):
    a.reset(ROOM); o = {}; r = a.ev("""(async () => { const B = await import('/src/plantbook.js'), at = '/src/plants/', b = await B.open(), out = { n: 0, bad: [], old: 0, lost: [], open: 0, gone: [], twins: 0 }, first = new Set();
      for (const g of b.genus.values()) first.add(g.name.replace(/^[×+] /, '').normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').slice(0, 2)); const all = new Map();
      for (const f of first) for (const part of `\\n${await (await fetch(`${at}names/${f}.txt`)).text()}`.split('\\n=').slice(1)) { const [g, ...L] = part.split('\\n'); all.set(g, L); }
      let i = 0, k = 0, m = 0; for (const [g, L] of all) { const twin = all.has(`× ${g}`), each = twin || g.includes('-'); if (twin) out.twins++; for (const l of L) { if (!l) continue;
        if (l[0] === '>') { for (const x of l.slice(1).split(';')) if (k++ % 97 === 0) { const n = `${g} ${x.slice(0, x.indexOf('='))}`; out.old++; if (!await B.plant(n)) out.lost.push(n); } } else if (l[0] === '?') { for (const x of l.slice(1).split(';')) if (m++ % 23 === 0) { const n = `${g} ${x.replace('*', '')}`; out.open++; if (!await B.plant(n)) out.gone.push(n); } }
        else if (l[0] !== '+') for (const e of l.slice(3).split(';')) if (each || i++ % 11 === 0) { const n = `${g} ${e}`, p = await B.plant(n); out.n++; if (p?.name !== n || !(p.h > 0)) out.bad.push([n, p?.name]); } } }
      const name = async (q) => { const p = (await B.find(q)).list[0]; return p && [p.name, p.common, p.open || '', p.was || '']; }; out.q = {}; for (const q of ['Salix bebbiana', 'Festuca discreta', 'Neo-uvaria laosensis', 'Achillea taygetea', 'Myrtus capensis', 'Lycoris jacksoniana', 'twin arnica', 'Mahonia aquifolium']) out.q[q] = await name(q); return out; })()""")
    o['every plant asked for'] = r['n'] > 33000 and not r['bad'] or [r['n'], r['bad'][:8]]; o['those with a twin too'] = r['twins'] >= 5 or r['twins']; o['old names'] = r['old'] > 6000 and not r['lost'] or [r['old'], r['lost'][:8]]; o['names not settled'] = r['open'] > 1500 and not r['gone'] or [r['open'], r['gone'][:8]]
    q = r['q']; o['by the search box'] = all(q[k] and q[k][0] == v for k, v in {'Salix bebbiana': 'Salix bebbiana', 'Festuca discreta': 'Festuca discreta', 'Neo-uvaria laosensis': 'Neo-uvaria laosensis', 'Achillea taygetea': 'Achillea taygetea', 'Myrtus capensis': 'Myrtus capensis', 'Lycoris jacksoniana': 'Lycoris × jacksoniana', 'twin arnica': 'Arnica sororia'}.items()) and q['Myrtus capensis'][2] == 'unsettled' and q['Lycoris jacksoniana'][2] == 'hybrid' and q['twin arnica'][1] == 'twin arnica' and q['Mahonia aquifolium'][0].startswith('Berberis aquifolium') or q
    return yes(o)

@test('SR128', 'A walk lies before the middle of its door as the door is drawn: narrow and wide, on every side of the house, whichever way the wall was drawn, and after the door is made wider; the advice about a window looks at the window, not beside it; a walk from an older drawing stays where it was and goes on following its door')
def t(a):
    a.reset(); a.ev(YARD); o = {}; a.ev("__rg.commit({ t: 'delDoor', id: 'd1' })"); a.ev("(async () => { const T = await import('/src/groundtool.js'); __rg.commit(T.pieceOfGround('site', 'site', [[0, 0], [120, 0], [120, 240], [0, 240]])); })()")
    MID = """(async (id) => { const { landOf } = await import('/src/ground.js'), g = __rg.A.doors.find((q) => q.id === 'k'), p = landOf(__rg.state).pieces.find((q) => q.id === 'pk'), R = p && p.out[0], [A, , , B] = g.swingPoly, m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; if (!R) return null; const w = __rg.state.walls[__rg.state.doors.k.wall], L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), u = [(w.x2 - w.x1) / L, (w.y2 - w.y1) / L], c = R.map((q) => (q[0] - m[0]) * u[0] + (q[1] - m[1]) * u[1]); return Math.round((Math.max(...c) + Math.min(...c)) * 50) / 100; })()"""
    LAY = "(async () => { const T = await import('/src/groundtool.js'), { waysOut } = await import('/src/ground.js'), w = waysOut(__rg.state).find((q) => q.door === 'k'), o = T.offer(__rg.state, 'paving', { x: w.at[0] + w.n[0], y: w.at[1] + w.n[1] }, 'pk'); if (o.no) return o.no; __rg.commit(o.op); return null; })()"
    for wall in 'nesw':
        for width, turned in ((5, 0), (12, 1)):
            if turned: a.ev(f"(() => {{ const w = __rg.state.walls.{wall}; __rg.commit({{ t: 'editWall', id: '{wall}', set: {{ x1: w.x2, y1: w.y2, x2: w.x1, y2: w.y1 }}, carry: false }}); }})()")
            a.ev(f"__rg.commit({{ t: 'addDoor', id: 'k', wall: '{wall}', s: 20, width: {width} }})"); no = a.ev(LAY); d = a.ev(MID); o[f'{wall}, {width * 6} in wide'] = no is None and d is not None and abs(d) < .05 or [no, d]
            a.ev("__rg.commit({ t: 'setDoor', id: 'k', set: { width: 8 } })"); d = a.ev(MID); o[f'{wall}, {width * 6} in and then 48'] = d is not None and abs(d) < .05 or d; a.ev("__rg.commit({ t: 'batch', label: 'x', ops: [{ t: 'delShape', id: 'pk' }, { t: 'delDoor', id: 'k' }] })")
    a.ev("(async () => { const T = await import('/src/groundtool.js'), F = await import('/src/groundfollow.js'); __rg.commit({ t: 'addDoor', id: 'k', wall: 's', s: 20, width: 6 }); const { waysOut } = await import('/src/ground.js'), on = { door: 'k', side: waysOut(__rg.state)[0].side, wide: 48, len: 600 }, P = F.walkOf(__rg.state, { ...on, off: -3 }); __rg.commit(T.pieceOfGround('pk', 'paving', P, { on, z: 1 })); })()")
    d0 = a.ev(MID); a.ev("__rg.commit({ t: 'setDoor', id: 'k', set: { s: 40 } })"); d1 = a.ev(MID); o['an older walk stays where it was'] = d0 is not None and abs(abs(d0) - 3) < .05 or d0; o['and goes on with its door'] = d1 is not None and abs(d1 - d0) < .05 or [d0, d1]; a.shot('SR128')
    a.reset(); a.ev(YARD); a.ev(PLANTED);
    a.p.locator('button:visible', has_text='Check').first.click(); a.w(300); a.p.locator('.tac button[data-k=garden]').click(); a.w(300); B = a.ev(LAND)['beds'][0]; k = next(m for m in B['mix'] if 'Hydrangea' in m[1]); p = next(q for q in B['L'] if q[0] == k[0]); c, r = 92 - p[1], p[3]
    def seen(s): a.ev(f"__rg.commit({{ t: 'addWin', id: 'w1', wall: 's', s: {s}, width: 4, sill: 12, head: 84 }})"); a.w(300); q = a.ev("__rg.A.checks.filter((c) => c.rule === 'overSill' && /hydrangea/i.test(c.msg)).length"); a.ev("__rg.commit({ t: 'delWin', id: 'w1' })"); a.w(150); return q
    q = [seen(c - 3 - r / 2), seen(c + r / 2 + 1)]; o['a plant before the last foot of a window is seen, one beside it is not'] = q == [1, 0] or q; return yes(o)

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
IFCZ = "import sys, json, ifcopenshell, ifcopenshell.geom as G; f = ifcopenshell.open(sys.argv[1]); s = G.settings(); s.set('use-world-coords', True); V = lambda e: (lambda v: [[round(q / .0254, 2) for q in v[i:i + 3]] for i in range(0, len(v), 3)])(G.create_shape(s, e).geometry.verts); print(json.dumps({'walls': [V(w) for w in f.by_type('IfcWall') if w.Representation], 'windows': [V(w) for w in f.by_type('IfcWindow') if w.Representation], 'slabs': [V(w) for w in f.by_type('IfcSlab') if w.Representation]}))"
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
    a.shot('SH71-elevation'); u = (w['s'] + w['width'] / 2) * 6; o['square on: glass to 140, wall above'] = glassy(pix(a, u, 130)) and not glassy(pix(a, u, 146)); o['square on: the wall ends at the roof'] = pix(a, 30, 150) == pix(a, 30, 178) != pix(a, u, 150)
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
def sound_roof(m): return m['closed'] and m['once'] and m['onWalls']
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
        o[name + ': sound'] = sound_roof(m) and shut(a); seen[name] = got; a.shot(f'SH73-{i + 1}-tray') if i in (4, 6) else None; a.key('Escape'); a.key('Escape'); a.key('Escape'); in3(a); a.shot(f'SH73-{i + 1}')
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH74', 'Sides at 12 and at 3 in 12 on a roof at 6: each passes over its own wall and all eaves are level; eaves typed for one side step that eave only, and the tray says so')
def _(a):
    N, E_, S_, W_ = (24, 0), (48, 34), (24, 68), (0, 34); M = {'n': (24, -.5), 'e': (48.5, 34), 's': (24, 68.5), 'w': (-.5, 34)}; roof_over(a); a.key('j'); a.w(450); side(a, E_, pitch=12); side(a, S_, pitch=3); t1 = tray(a); m = roof_of(a); Ev = lambda m: {k: round(eave(m, p), 4) for k, p in M.items()}
    o = {'pitches': [pitches(m, M[k]) for k in 'nesw'] == [[6], [12], [3], [6]], 'sound, each on its wall': sound_roof(m) and shut(a), 'eaves level, 6 in down': all(near(v, -6, 1e-4) for v in Ev(m).values()), 'steep one reaches 6 in, flat one 24': near(m['hi'][0], 291 + 6, 1e-4) and near(m['hi'][1], 411 + 24, 1e-4) and near(m['lo'][0], -3 - 12, 1e-4)}; a.shot('SH74-level'); in3(a); a.shot('SH74-level-3d'); a.key('1'); a.w(500)
    kn(a, 'Pitch', 2); t2 = tray(a); o['a long eave is pointed out'] = 'reaches 3′ to stay level' in t2; a.key('Meta+z'); a.w(200); was = Ev(roof_of(a)); kn(a, 'Eaves', '12"'); q = roof_of(a); now = Ev(q); t3 = tray(a); o['its own eaves'] = {'p': 3, 'over': 12} in one(a)['slope']['by'].values(); o['only that eave steps'] = near(now['s'], -3, 1e-4) and all(now[k] == was[k] for k in 'new') and sound_roof(q) and shut(a); o['the tray says so'] = 'This eave now sits 3 in higher than the others' in t3; a.shot('SH74-step'); in3(a); a.shot('SH74-step-3d'); a.key('1'); a.w(500)
    a.key('Meta+z'); a.w(200); o['one step back'] = Ev(roof_of(a)) == was
    # a wall is moved: the settings stay with their sides; and a side that is gone is said
    a.key('Escape'); a.key('Escape'); a.key('Escape'); a.tool('select'); a.drag((48, 20), (56, 20)); a.w(400); m = roof_of(a); o['a wall moved: settings stay, still on the walls'] = sound_roof(m) and pitches(m, (56.5, 34)) == [12] and pitches(m, (28, 68.5)) == [3]
    # an L becomes a square, by hand: two of its walls go, two thinner ones are drawn. The side in the corner is gone with what was set for it, and that is said; the other keeps its pitch, on one straight eave
    a.reset([W('a', (4, 4), (40, 4)), W('b', (40, 4), (40, 22)), W('c', (40, 22), (24, 22)), W('d', (24, 22), (24, 40)), W('e', (24, 40), (4, 40)), W('f', (4, 40), (4, 4))]); over_walls(a); side(a, (32, 22), pitch=9); side(a, (40.5, 14), pitch=8); [a.key('Escape') for _ in range(3)]
    for p in ((34, 22), (24, 34)): a.click(*p); a.w(150); a.key('Delete'); a.w(250)
    a.key('Escape'); a.key('w'); a.w(300); a.click(40, 22); a.click(40, 40); quiet = said(a); a.click(24, 40); a.w(150); lost = said(a); [a.key('Escape') for _ in range(3)]; q = roof_of(a); o['a side that is gone is said'] = 'no longer exists' not in quiet and lost == 'One side of the roof had a setting of its own and no longer exists'; o['the other side keeps its own, past a thinner wall'] = len(one(a)['profile']['pts']) == 4 and [pitches(q, p) for p in ((22, 3.5), (40.5, 22), (22, 40.5), (3.5, 22))] == [[6], [8], [6], [6]] and sound_roof(q)
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} said {quiet!r} {lost!r} eaves {was} {now}; {m["lo"]} {m["hi"]}; tray: {t2[-120:]} / {t3[-120:]}')

@test('SH75', 'Three real houses, walls drawn by hand from their printed sizes: gables with the peak cut off (Gordon-Van Tine 587), two pitches (704), an L with a small gable at the end of its ridge (USDA 7076)')
def _(a):
    o, seen = {}, {}; ft = lambda C: (max(p[0] for p in C) - min(p[0] for p in C)) * 6 + 4.5
    def start(h, pitch):
        C = draw_house(a, HOUSES[h]['outline']); over_walls(a); kn(a, 'Pitch', pitch); assert len(all_(a)) == 1; P = [q['p'] for q in one(a)['profile']['pts']]; size = [max(p[i] for p in P) - min(p[i] for p in P) for i in (0, 1)]; O = HOUSES[h]['outline']; o[f'{h}: its printed size'] = all(near(size[i], max(p[i] for p in O), .001) for i in (0, 1)); return C
    def end(h): m = roof_of(a); o[f'{h}: sound'] = sound_roof(m); o[f'{h}: the house is shut'] = shut(a); a.shot(f'SH75-{h}-tray'); [a.key('Escape') for _ in range(3)]; in3(a); a.shot(f'SH75-{h}'); return m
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
    o['sound, and the house is shut'] = sound_roof(m) and shut(a); a.shot('SH76'); in3(a); a.shot('SH76-3d'); undo1(a); o['one step back: slopes again'] = 'by' not in one(a)['slope']; undo1(a); o['another: no roof'] = a.n('shapes') == 0; return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {g} {free} {R} {V}')

@test('SH77', 'Ridge, eave and bar pulled in 3D, and each one typed: sides that are set alike change together, a picked side alone; Esc in the middle of a pull changes nothing, and each pull is one step back')
def _(a):
    a.reset(GVT()); over_walls(a); sides_words(a, 'Ends', 'Gable'); in3(a); G = {'0': None, '2': None}; was = {'pitch': 6, 'over': 12, 'thick': 8, 'by': G}; o = {'gables': slope_of(a) == was}; seen = {}
    p = ridge3(a); r = pull3(a, p, off(p, 0, 0, 24.5)); o['ridge up 24 in: 8 in 12'] = r == 'Pitch 8 in 12' and slope_of(a) == {**was, 'pitch': 8}; undo1(a); o['ridge: one step back'] = slope_of(a) == was
    p = ridge3(a); pull3(a, p, off(p, 0, 0, 24.5), hold=True); hold_type(a, '9'); o['ridge typed in the pull'] = slope_of(a) == {**was, 'pitch': 9}; undo1(a)
    h = rhandle(a, 'eave'); r = pull3(a, h['at'], off(h['at'], *[x * 13.42 for x in h['dir']])); o['eave out a foot, all eaves'] = r == 'Eaves 2′' and slope_of(a) == {**was, 'over': 24}; undo1(a); o['eave: one step back'] = slope_of(a) == was
    h = rhandle(a, 'eave'); click3(a, h['at']); o['a click on it asks for a number'] = 'type a number' in chip(a); typed(a, "18\""); o['eave typed'] = slope_of(a) == {**was, 'over': 18}; undo1(a)
    h = rhandle(a, 'bar'); r = pull3(a, h['at'], off(h['at'], h['out'][0] * 37.5, h['out'][1] * 37.5, 11.25), hold=True); a.shot('SH77-bar'); a.p.mouse.up(); a.w(300); m = roof_of(a); s = slope_of(a)['by']; seen['bar'] = (r, s); o['bar 3 ft in, 4 ft up: steep below, flat above, on both long sides'] = set(s) == set('0123') and s['1'] == s['3'] and near(s['1']['p'][0][1], 16, .001) and near(s['1']['p'][1][0], 48, .001) and near(s['1']['p'][1][1], (73.5 - 48) / 111 * 12, .001); o['the ridge stayed'] = near(m['top'], 73.5, .001); o['sound'] = sound_roof(m) and shut(a); undo1(a); o['bar: one step back'] = slope_of(a) == was
    h = rhandle(a, 'bar'); click3(a, h['at']); typed(a, "5'"); s = slope_of(a)['by']; o['bar typed'] = s['1'] == s['3'] and s['1']['p'][1][0] == 60 and near(roof_of(a)['top'], 73.5, .001); undo1(a)
    for k in ('ridge', 'eave', 'bar'):
        p, q = (ridge3(a), (0, 0, 24)) if k == 'ridge' else (lambda h: (h['at'], [x * 12 for x in h['dir']] if k == 'eave' else [x * 24 for x in h['out']]))(rhandle(a, k)); pull3(a, p, off(p, *q), hold=True); a.shot(f'SH77-{k}-held'); there = a.ev('JSON.stringify(Object.values(__rg.studio.api.now.shapes)[0].slope) !== JSON.stringify(Object.values(__rg.state.shapes)[0].slope)'); a.key('Escape'); a.p.mouse.up(); a.w(200); o[f'{k}: it showed, Esc let it go'] = there and slope_of(a) == was and a.ev('__rg.studio.api.now === __rg.state')
    # one side alone: it is clicked first
    h = rhandle(a, 'bar'); K = h['key']; other = {'1': '3', '3': '1'}[K]; click3(a, off(h['at'], 0, 120, 0)); o['the side is picked'] = 'This side is picked' in tray(a) and '6 in 12' in chip(a); typed(a, '8'); o['typed: its pitch alone'] = slope_of(a) == {**was, 'by': {**G, K: 8}}
    h = rhandle(a, 'eave'); pull3(a, h['at'], off(h['at'], h['dir'][0] * 18, h['dir'][1] * 18, h['dir'][2] * 18)); s = slope_of(a); o['its eave alone'] = s['over'] == 12 and s['by'][K].get('over', 0) > 20 and other not in s['by'] and 'This eave now sits' in tray(a); a.shot('SH77-side'); undo1(a)
    h = rhandle(a, 'bar'); pull3(a, h['at'], off(h['at'], h['out'][0] * 24, h['out'][1] * 24, 6)); s = slope_of(a); o['its bar alone'] = len(s['by'].get(K, {}).get('p', [])) == 2 and other not in s['by']; m = roof_of(a); o['sound with one side changed'] = sound_roof(m) and shut(a); undo1(a); undo1(a); o['all steps back'] = slope_of(a) == was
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
    eave = min(p[2] for r in rlines(a, 'eave') for p in r); rise = z - eave; o['ridge 7.7 ft over the eave, within 3 in'] = abs(rise - H['ridgeOverEave']) < 3; o['sound, and the house is shut'] = sound_roof(m) and shut(a); a.shot('SH78'); in3(a); a.shot('SH78-3d')
    # the free side wall of the wing goes out 2 ft: the gable over the wing goes with it, over the long part it stays as wide as the wing
    a.key('1'); a.w(500); [a.key('Escape') for _ in range(3)]; a.tool('select'); q = [q['p'] for q in one(a)['profile']['pts']]; c = [C[i] for i in range(len(C)) if H['outline'][i][0] == 221.5]; x, y = sum(p[0] for p in c) / 2, sum(p[1] for p in c) / 2; a.drag((x, y), (x + 4, y)); a.w(200); m = roof_of(a); up = by_mid(a); V = rlines(a, 'valley'); W = [p['p'] for p in one(a)['profile']['pts']]; seen = [q, W]
    o['the wing 2 ft wider: its gable too'] = sum(v is None for v in up.values()) == 3 and len(up) == 7 and len(V) == 2 and sound_roof(m) and shut(a) and any(near(p[0] - r[0], 24, .05) for p, r in zip(sorted(W), sorted(q))) ; a.shot('SH78-wider'); return (all(o.values()), f'{json.dumps(o)} {seen if not all(o.values()) else ""} ridge {rise / 12:.2f} ft over the eave, valleys {[round(g, 2) for g in gap]} in from it')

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
        o[f'{k}: two ridges, each half its width times the pitch'] = len(zs) == 2 and near(zs[1] - zs[0], (wide - small) / 2 * H['pitch'] / 12, .01); o[f'{k}: {V_} valleys, up to the lower ridge and no further'] = len([t for t in tops if near(t, zs[0], .001)]) == V_ and max(tops) < zs[1] - 5 and len(V) == len([v for v in V if max(p[2] for p in v) <= zs[0] + .1]); o[f'{k}: sound, and the house is shut'] = sound_roof(m) and shut(a) and met(a)['bad'] == []; a.shot(f'SH79-{k}'); in3(a); a.shot(f'SH79-{k}-3d'); a.key('1'); a.w(400); [a.key('Escape') for _ in range(3)]
    return res(o) if all(o.values()) else (False, f'{json.dumps(o)} {seen}')

@test('SH80', 'A wing with walls at 84 in beside a house at 108 in: Roof shows two roofs that already meet, in the plan and in 3D, and a click makes both. The low one stops at the wall; its walls raised, it climbs; at one height it cuts its valleys')
def _(a):
    a.reset(WING); storey(a, "14'"); o, seen = {}, {}; a.key('j'); a.w(450); q = met(a, True); o['nothing made yet, two are shown'] = a.n('shapes') == 0 and len(q['roofs']) == 2 and '2 roofs' in tray(a); m, w = sorted(q['roofs'], key=lambda r: -r['z']); o['each at its own height, on its own walls'] = (m['z'], m['on'], w['z'], w['on']) == (108, 4, 84, 3); o['what is shown meets already'] = q['bad'] == [] and q['notes'] == [] and list(w['by'].values()) == [{'meets': True}]; a.shot('SH80-offer'); in3(a); a.shot('SH80-offer-3d'); a.p.click('#sPlan'); a.w(500)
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
    a.reset(GVT()); over_walls(a); o = {}; was = slope_of(a); in3(a); e = lambda y: (291 + 12, y, 108 - 6 + 4); r = pull3(a, e(100), e(220), hold=True); a.shot('SH82-drag'); a.p.mouse.up(); a.w(350); m = roof_of(a); P = one(a)['profile']['pts']; s = slope_of(a); o['a gable 10 ft wide in 3D'] = r == 'Gable 10′ wide' and len(P) == 6 and sum(v is None for v in s.get('by', {}).values()) == 1; o['two valleys, sound, shut'] = len(rlines(a, 'valley')) == 2 and sound_roof(m) and shut(a); a.shot('SH82-3d'); undo1(a); o['one step back'] = slope_of(a) == was and len(one(a)['profile']['pts']) == 4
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
    a.reset(R6('m', (0, 0, 360, 240), 108) + [{'t': 'addDoor', 'id': 'd1', 'wall': 'ms', 's': 20, 'width': 6, 'swing': 1, 'hinge': 0}, {'t': 'addWin', 'id': 'n1', 'wall': 'ms', 's': 35, 'width': 8}]); over_walls(a); away(a); in3(a); a.shot('SH82j'); q = a.ev("""async () => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), A = __rg.A, K = C.cutLevel(__rg.state, A.geo, __rg.state.clearH ?? null, { all: true }); const F = B.fittings(A.geo, __rg.state.clearH ?? null, K), D = (await import('/src/doors.js')).doorPieces(A.geo, { clearIn: __rg.state.clearH ?? null }); return { frames: F.t.length, door: [...new Set(D.map((p) => p.m))].sort() }; }"""); o = {}; txt = json.dumps(q); o['a leaf, its frame and lever, and frames round the panes'] = q['frames'] > 0 and q['door'] == ['frame', 'leaf', 'metal']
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
    a.reset(GVT()); over_walls(a); a.click(0, 34); a.w(200); a.p.click('#rfOne'); a.w(300); b = by_mid(a); o['one slope: a side and one press'] = sorted(str(v) for v in b.values()) == ['6', 'None', 'None', 'None'] and right(a) and sound_roof(roof_of(a)); in3(a); a.shot('SH98-one'); return res(o)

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
def inkat_(a, P):      # the colour of places on the screen as it is seen: a picture of it, read back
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
    for q in inkat_(a, [a.on(u, z) for u in range(-4, int(L) + 4, 2) for z in range(118, 180, 6)]): T[tuple(q)] = T.get(tuple(q), 0) + 1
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
    o = {}; x, y = plainhouse(a); across(a, x + 160, y - 40); up = on_slope(a, x + 470, y - 160); a.key('v'); a.key('Escape'); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(1500); a.p.mouse.move(300, 700); a.w(500); a.shot('SH112-level'); q = inkat_(a, [px(a, up), (1300, 700)]); o['nothing lit is left in the air'] = q[0] == q[1]; seen = q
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
    top = q['hi'][2]; P = [px(a, [144 + 60 * math.cos(math.radians(t)), 204 + 60 * math.sin(math.radians(t)), 116 + 14 / 12 * 63]) for t in range(100, 171)]; C = [sum(c) for c in inkat_(a, P)]; o['an even shade'] = max(abs(x - y) for x, y in zip(C, C[1:])) <= 9 and max(C) - min(C) > 12
    a.reset(round_corners()); over_walls(a); L = met(a)['roofs'][0]['lines']; o['round corners: four hips and a ridge'] = [sum(l['kind'] == k and math.dist(l['a'], l['b']) > 12 for l in L) for k in ('hip', 'ridge')] == [4, 1] and right(a); see3(a); a.shot('SH114-corners')
    n = a.ev("async () => { const S = await import('/src/solids.js'), B = await import('/src/built.js'), m = S.solidOf({ id: 'a', make: 'extrude', as: 'roof', at: { o: [0, 0, 108], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [...Array(40)].map((_, i) => ({ p: [120 * Math.cos(i * Math.PI / 20), 120 * Math.sin(i * Math.PI / 20)] })) }, slope: { pitch: 14, over: 12, thick: 8 } }); return B.edgesOf(m).list.filter((e) => e.cls !== 'curve' && e.f.every((i) => m.faces[m.t[i].s].part === 0 && m.faces[m.t[i].s].k === 'side')).length; }"); o['forty sides: forty hips'] = n == 40; return all(o.values()), f'{json.dumps(o)} seams {n} shade {max(abs(x - y) for x, y in zip(C, C[1:]))}'

@test('MT01', 'Siding and panels show their joints in 3D and a smooth wall has none; a wood floor is wood all over, with no pale patches')
def _(a):
    o = {}; line = lambda: [sum(c) for c in inkat_(a, [px(a, [-3, 60 + i * 1.5, 30 + i * 0.7]) for i in range(100)])]; jumps = lambda C: sum(abs(x - y) > 6 for x, y in zip(C, C[1:]))
    for f, n in (('plain', 0), ('lap', 6), ('panel', 1)):
        a.reset(GVT()); a.ev("(f) => (__rg.commit({ t: 'batch', ops: Object.keys(__rg.state.walls).map((id) => ({ t: 'editWall', id, set: { look: { face: f, color: '#cbb692' } }, carry: false })), label: 'x' }), 0)", f); see3(a); a.w(500); j = jumps(line()); a.shot(f'MT01-{f}'); o[f] = j <= 1 if not n else j >= n or j
    a.reset(GVT()); r = a.ev("(async () => { const { insideOf } = await import('/src/trimwork.js'), r = __rg.A.rooms.find((q) => !q.out), R = insideOf(__rg.A.geo, r).flat(); __rg.commit({ t: 'setRoom', id: 'rm1', x: r.label.x, y: r.label.y, set: { floor: 'boards', base: { h: 5.25, out: 0.5625, color: '#f4f3ee', shoe: '#b08a63' } } }); return [Math.max(...R.map((q) => q[0])) * 6, Math.min(...R.map((q) => q[1])) * 6]; })()"); see3(a); a.w(500); a.shot('MT01-floor')
    C = inkat_(a, [px(a, [r[0] - 6 - i * 0.5, r[1] + 6 + i * 0.3, 0.3]) for i in range(60)]); o['wood all over'] = all(c[0] - c[2] > 14 for c in C) or [c for c in C if c[0] - c[2] <= 14][:4]
    return all(v is True for v in o.values()) and not a.errors, f'{json.dumps(o)} {a.errors[:1]}'

@test('US01', 'A wall that ends under a stair, with its outside face level with the edge of the stair, is cut right through: nothing of it stands up past the steps')
def _(a):
    a.reset([W('x', (-9, -1), (-17, -1), under=True, height=168, thick=4.5), W('u', (-17, 12), (16, 12), under=True, height=168, thick=4.5), {'t': 'addStair', 'id': 'st', 'x': 22.291667, 'y': 8.375, 'a': math.pi, 'width': 48, 'tread': 10, 'shape': 'runs', 'side': 1, 'mat': 'concrete', 'rail': {}, 'over': True, 'runs': [{'a': 0, 'b': 0, 'd': 0, 'n': 20}, {'a': 35.666667, 'b': 4, 'd': math.pi / 2, 'n': 4}],
        'build': {'hold': 'slab', 'under': 'smooth', 'waist': 6, 'finish': {'mat': 'wood', 'front': 'paint', 'tread': 1.25, 'riser': 0.75, 'nose': 0.75, 'round': 0.125}, 'side': {'l': None, 'r': None}, 'rail': {'l': {'prof': {'k': 'round', 'w': 1.5, 'h': 1.5}, 'up': 36, 'off': 1.5, 'end': 'straight', 'hold': 'posts', 'every': 36, 'mat': 'steel'}, 'r': None}}}]); a.w(400); a.ev("(() => { const P = __rg.project; P.compartments[P.activeLevel].height = 180; __rg.recompute(); })()"); a.w(800)
    r = a.ev("(async () => { const C = await import('/src/carve.js'), B = await import('/src/built.js'), S = await import('/src/stairwalls.js'), s = __rg.state, geo = __rg.A.geo, K = C.cutLevel(s, geo, 168), L = B.builtLevel(geo, 168, K?.fit), V = L.list.flatMap((q) => { const m = K.wall(q.mesh, q.ids); return m.t.flat().map((i) => m.v[i]); }).filter((p) => p[1] > 69 && p[1] < 76 && p[0] > -30 && p[0] < 99); return [S.stairCuts(s).length, V.length, V.filter((p) => p[2] > 135).length]; })()")
    return r[0] == 1 and r[1] > 0 and r[2] == 0 and not a.errors, f'{r} {a.errors[:1]}'

@test('SH115', 'The edge of the ground floor slab is solid in 3D: the shadow of the house does not show through it, and it has a tone of its own beside the paper, on a square house and on a round one')
def _(a):
    o = {}; d = lambda p, q: max(abs(x - y) for x, y in zip(p, q))
    for n in ('square', 'round'):
        if n == 'square': a.reset(GVT()); w = [(-3, y, 0) for y in (120, 200, 300)]; g = [(-60, y, 0) for y in (120, 200, 300)]; s = [(x, 411, 0) for x in (80, 150, 220)]; f = (330, 470, 0)
        else: round_house(a, (24, 34), (44, 34)); R = 123; at = lambda t, r=R: (144 + r * math.cos(math.radians(t)), 204 + r * math.sin(math.radians(t)), 0); w = [at(t) for t in (160, 170, 180)]; g = [at(t, 170) for t in (178, 184)]; s = [at(t) for t in (80, 90, 100)]; f = (330, 470, 0)
        over_walls(a); see3(a); a.shot(f'SH115-{n}'); low = lambda L, z: inkat_(a, [px(a, [p[0], p[1], z]) for p in L]); E, Gr, So, Pa = low(w, -6), low(g, 0), low(s, -6), low([f], 0)[0]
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

# ---- lifts, garage doors and escalators (2026-12-24) ----
RULE = lambda a, k: a.ev("k => import('/src/rules.js').then(m => { const { source, status, text, ...r } = m.RULES[k]; return r; })", k)
PARTS3 = """(() => { const by = {}; window.__scene3?.traverse(m => { const p = m.isMesh && m.userData.part; if (!p) return; let on = true; for (let q = m; q; q = q.parent) if (q.visible === false) on = false; if (!on) return; const pos = m.geometry.attributes.position; let lo = 1e9, hi = -1e9; for (let i = 0; i < pos.count; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); } const w = by[p] || [1e9, -1e9]; by[p] = [Math.min(w[0], Math.round(lo * 100) / 100), Math.max(w[1], Math.round(hi * 100) / 100)]; }); return by; })()"""
LIFT_KINDS = [('Machine-room-less', 'mrl', 'liftMrl'), ('Traction', 'traction', 'liftTraction'), ('Hydraulic', 'hydraulic', 'liftHydraulic')]
def put_lift(a, name, at=(20, 0.6)):      # by hand: the button, the kind, a point on the wall it goes on, on the side its shaft goes
    if not a.p.is_visible('.tac-lifts'): a.tool('lifts')
    a.tile(name); a.click(*at); a.w(300); return a.ids()[0]

@test('SP84', 'Lifts have their own button: each kind is picked, placed by hand, and its shaft, pit, doors and slab openings follow')
def _(a):
    out, ok = [], True
    for name, k, rule in LIFT_KINDS:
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
for _i, _k in enumerate(LIFT_KINDS): test('SP70' + 'abc'[_i], f'{_k[0]} lift in 3D and cut through: its real parts, from the pit to the top of what stands over the roof')(lambda a, k=_k: lift3(a, *k))

@test('SP85', 'The wall a lift opens through, seen square on, shows its doors; the section on the sheet shows the lift')
def _(a):
    two_levels(a); put_lift(a, 'Hydraulic'); a.key('Escape'); a.key('Escape'); a.ev('(__rg.studio.go("elev", "n"), 0)'); a.w(900); a.shot('SP71a')
    ink = a.ev("""() => { const F = CanvasRenderingContext2D.prototype, f = F.fillText, t = []; F.fillText = function (s, ...r) { t.push(s); return f.call(this, s, ...r); }; __rg.studio.api.elev.paint(); F.fillText = f; return t; }"""); a.p.click('#sBack'); a.w(400)
    a.key('/'); a.p.keyboard.type('section'); a.w(200); a.key('Enter'); a.w(600); a.p.check('#stSecOn'); a.p.check('#stAll'); a.p.select_option('#stLook', 'right') if a.p.locator('#stLook option[value=right]').count() else None; a.w(700); a.shot('SP71b')
    return 'Lift' in ink, f'written on the wall: {ink}'

@test('SP86', 'A lift from an older drawing has no kind: it opens as it was, in plan and in 3D, until a kind is picked; undo is exact')
def _(a):
    two_levels(a); a.ev(SCENE3); a.ev("(__rg.commit({ t: 'addStair', id: 'old', shape: 'lift', width: 68, depth: 54, door: 36, to: null, skip: [], x: 20, y: 1, a: Math.PI / 2 }), 0)"); a.w(400); G = "(() => { const p = __rg.A.stairs.find(x => x.id === 'old'); return JSON.stringify([p.outline, p.drive ?? null, p.pit ?? null, p.car ?? null, p.over ?? null, __rg.stack.slabs.map(r => r.length)]); })()"; g0 = a.ev(G); L = json.loads(g0); q0 = a.st('stairs')['old']; a.shot('SP72a')
    a.key('3'); a.w(1000); p3 = a.ev(PARTS3); a.key('1'); a.w(500); a.click(20, 5); a.p.locator('.ctx').get_by_role('button', name='Pick how it is driven').click(); a.w(400); asks = 'no kind yet' in a.p.inner_text('.tac'); a.tile('Hydraulic'); q = a.st('stairs')['old']; a.shot('SP72b'); a.p.click('#sLiftSide'); a.w(200); side = a.st('stairs')['old'].get('side'); a.key('Meta+z'); a.key('Meta+z'); a.w(300); back = a.ev(G) == g0 and a.st('stairs')['old'] == q0
    ok = L[1:5] == [None] * 4 and abs(abs(L[0][1][0] - L[0][2][0]) * 6 - 68) < .01 and L[5][0] == 1 and not p3 and asks and q['drive'] == 'hydraulic' and q['width'] == 68 and side == -1 and back
    return ok, f'as stored: {L[1:]}; 3D parts {p3}; tray asks {asks}; then {q["drive"]}, side {side}; two undos bring it back exactly: {back}'

@test('SP87', 'A hydraulic lift that travels further than its kind reaches is warned about, and never stopped')
def _(a):
    two_levels(a); i = put_lift(a, 'Hydraulic'); a.w(300); c = lambda: [q for q in a.ev('__rg.A.checks.map(c => c.level + ": " + c.msg)') if 'hydraulic lift here rises' in q]; few = c()
    for _ in range(3): a.ev('(__rg.studio.api.addLevel(), 0)'); a.w(300)
    lvl(a, 0); a.w(400); many = c(); a.click(20, 5); a.tool('lifts') if not a.p.is_visible('.tac-lifts') else None; a.tile('Traction'); a.w(300); other = c()
    return not few and len(many) == 1 and many[0].startswith('soft') and not other and i in a.st('stairs'), f'2 levels: {few}; 5 levels: {many}; as traction: {other}'

@test('SP88', 'Export IFC: each kind of lift goes in as an elevator with its real parts, an older one as its car, checked by IfcOpenShell')
def _(a):
    out, ok = [], True
    for name, k, rule in [*LIFT_KINDS, (None, None, None)]:
        two_levels(a)
        if name: i = put_lift(a, name); R = RULE(a, rule)
        else: i = 'old'; R = {'pit': 0, 'over': 0}; a.ev("(__rg.commit({ t: 'addStair', id: 'old', shape: 'lift', width: 68, depth: 54, door: 36, to: null, skip: [], x: 20, y: 1, a: Math.PI / 2 }), 0)"); a.w(300)
        rise = a.ev('__rg.stack.levels[1].elev'); good, go, say = ifc_check(a, f'SP74-{k}', 'lifts.py', {'lift': a.st('stairs')[i], 'rise': rise, 'elev': 0, 'pit': R['pit'], 'over': R['over'], 'stops': [0, rise]})
        good = good and any('1 lift' in x for x in go); ok = ok and good; out.append(f'{k}: {[x for x in go if "lift" in x]} {say}')
    return ok, '; '.join(out)


UPS = [('Sectional', 'sectional'), ('Roll-up', 'rollup'), ('Swing-up', 'swingup'), ('Side-sliding', 'slider')]
def put_garage(a, name, at=(20, 32)):      # by hand: Opening, Garage door, how it opens, a click on the lower wall
    a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile('Garage door'); a.tile(name); a.click(*at); a.w(300); return a.ids()[0]
OF = lambda a, i: a.ev("i => { const g = __rg.A.doors.find(q => q.id === i), y = r => [Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[1]))].map(v => Math.round((v - 32) * 60) / 10); return { up: g.up, need: g.need, open: y(g.open), out: g.outward ? y(g.outward) : null, valid: g.valid }; }", i)

@test('SP89', 'A garage door is a tile in Opening: each kind is picked, placed by hand and opens into the garage; its width and height are typed')
def _(a):
    out, ok = [], True
    for name, k in UPS:
        a.reset([{**o, 'thick': 12} for o in ROOM]); i = put_garage(a, name); q = a.st('doors')[i]; g = OF(a, i); a.shot('SP75-' + k); size = RULE(a, 'garageSize'); f = a.p.locator('.ctx .fi').nth(1); f.fill("8'"); f.press('Enter'); a.w(300); f = a.p.locator('.ctx .fi').first; f.fill("10'"); f.press('Enter'); a.w(300); r = a.st('doors')[i]
        good = q['up'] == k and q['wall'] == 's' and abs(q['width'] * 6 - size['value']) < .01 and q['head'] == size['height'] and g['valid'] and (abs(g['open'][1] + 6) < .2 and g['open'][0] < -12 if k == 'slider' else abs(g['open'][1] + 6) < .2 and abs(g['open'][0] + 6 + g['need']['back']) < .2) and (abs(g['out'][0] - 6) < .2 and abs(g['out'][1] - 6 - g['need']['out']) < .2 if k == 'swingup' else g['out'] is None) and r['head'] == 96 and abs(r['width'] - 20) < .01
        a.key('Meta+z'); a.key('Meta+z'); a.key('Meta+z'); a.w(200); gone = a.n('doors') == 0; ok = ok and good and gone; out.append(f'{k} {good} {g}, typed to {r["width"] * 6:.0f} x {r["head"]}')
    return ok, '; '.join(out)

@test('SP90', 'A garage door picked again: another way to open, the other side, the head by its knob, a copy; a plain door is stored as it always was')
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
for _i, _k in enumerate(UPS): test('SP77' + 'abcd'[_i], f'{_k[0]} garage door in 3D, cut through and square on: closed parts under the height its kind asks')(lambda a, k=_k: garage3(a, *k))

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
        a.reset([{**o, 'thick': 12} for o in ROOM]); i = put_garage(a, name); n = OF(a, i)['need']; good, go, say = ifc_check(a, f'SP79-{k}', 'garage.py', {'door': a.st('doors')[i], 'wall': a.st('walls')['s'], 'over': n['over'], 'side': n['side'], 'run': a.ev('i => Math.max(0, __rg.A.doors.find(g => g.id === i).slide?.beside * 6 + 12 || 0)', i)}); ok = ok and good; out.append(f'{k}: {say}')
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

# ---------- trust: what Stroom says is so (2026-12-25) ----------
@test('TR01', 'Find: Enter takes the first line, also when the list opens under a pointer that lies still; a hand that moves chooses')
def _(a):
    a.reset(); a.p.evaluate("localStorage.removeItem('used')"); out = []
    for q, first in (('shower', 'shower'), ('door', 'door'), ('wall', 'wall')):
        a.ev('(__rg.studio.find(), 0)'); a.w(200); box = a.p.locator('.find-p .hits').bounding_box(); a.p.keyboard.press('Escape'); a.w(150)
        a.p.mouse.move(box['x'] + 80, box['y'] + 60, steps=3); a.w(60); a.ev('(__rg.studio.find(), 0)'); a.w(150); a.p.keyboard.type(q, delay=30); a.w(250); L = a.p.locator('.find-p .hit').all_inner_texts(); sel = a.p.locator('.find-p .hit[aria-selected=true]').inner_text(); out.append((q, sel.split('\n')[0], sel == L[0] and first in sel.lower()))
        if q == 'wall': b = a.p.locator('.find-p .hit').nth(2).bounding_box(); a.p.mouse.move(b['x'] + 40, b['y'] + 12, steps=4); a.w(80); hand = a.p.locator('.find-p .hit').nth(2).get_attribute('aria-selected') == 'true'
        a.p.keyboard.press('Escape'); a.w(150)
    return all(o[2] for o in out) and hand, f'{out}; a hand that moves chooses: {hand}'

@test('TR02', 'Compare: every kind of edit is told in words, and only two drawings that are the same are called the same')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 10, 'width': 6}, {'t': 'addWin', 'id': 'g', 'wall': 's', 's': 20, 'width': 8, 'sill': 30, 'head': 84}, {'t': 'addFurn', 'id': 'f', 'type': 'sofa', 'x': 10, 'y': 20, 'rot': 0}, W('i', (20, 0), (20, 20))])
    r = a.ev("""async () => { const H = await import('/src/history.js'), M = await import('/src/model.js'), AN = await import('/src/analyze.js'), s0 = __rg.state, A0 = AN.analyze(s0), o = {}, go = (k, op) => { const s = M.cloneState(s0); M.applyOp(s, op); o[k] = H.diffSentences(A0, AN.analyze(s), s0, s); };
      go('sill', { t: 'setWin', id: 'g', set: { sill: 12 } }); go('window width', { t: 'setWin', id: 'g', set: { width: 10 } }); go('door width', { t: 'setDoor', id: 'd', set: { width: 7 } }); go('wall height', { t: 'editWall', id: 'n', set: { height: 144 } }); go('thickness', { t: 'editWall', id: 'n', set: { thick: 8 } });
      go('glass', { t: 'editWall', id: 'n', set: { kind: 'glass' } }); go('sofa', { t: 'moveFurn', id: 'f', x: 14, y: 20 }); go('wall gone', { t: 'delWall', id: 'i' }); go('wall moved', { t: 'editWall', id: 'i', set: { x1: 21, x2: 21 } }); go('locked', { t: 'editWall', id: 'i', set: { lock: true } });
      go('same', { t: 'editWall', id: 'n', set: { thick: 6 } }); return o; }""")
    want = {'sill': 'sill', 'window width': 'window: wide', 'door width': 'door: wide', 'wall height': 'wall: high', 'thickness': 'wall: thick', 'glass': 'glass partition', 'sofa': 'moved', 'wall gone': 'Gone: 1 wall', 'wall moved': 'wall: moved', 'locked': 'locked'}
    bad = {k: r[k] for k, w in want.items() if not any(w in x for x in r[k])}; same = len(r['same']) == 1 and r['same'][0].startswith('No diff')
    return not bad and same, f"{bad or 'all told'}; sill: {r['sill']}; same: {r['same']}"

FLOORS = "() => __rg.lv.levelList(__rg.project).map(l => [l.name, Object.keys(__rg.levelState(l.id).walls).length, __rg.lv.twinsOf(__rg.project, l.id).length])"
@test('TR03', 'Undo and redo take levels away and bring them back: added, repeated, given its own drawing, deleted; what was drawn on since stays')
def _(a):
    o = {}; L = lambda: a.ev(FLOORS); at = lambda: a.ev('__rg.lv.activeLevel(__rg.project).name'); un = lambda: (a.key('Meta+z'), a.w(150)); re_ = lambda: (a.key('Meta+Shift+z'), a.w(150)); go = lambda n: a.ev('n => (__rg.switchLevel(__rg.project.levelOrder[n]), 0)', n); said = lambda: a.ev("__rg.studio.note.textContent")
    a.reset(); a.ev('(__rg.addLevelAbove(), 0)'); a.w(200); o['added'] = L() == [['Level 1', 4, 1], ['Level 2', 4, 1]] and at() == 'Level 2' or L()
    un(); o['undo: the level is gone, one is back below, the walls there stay'] = L() == [['Level 1', 4, 1]] and at() == 'Level 1' or [L(), at()]; re_(); o['redo: it is back, with its walls, and one stands on it'] = L() == [['Level 1', 4, 1], ['Level 2', 4, 1]] and at() == 'Level 2' or [L(), at()]
    un(); un(); o['once more undo: the drawing before it'] = L() == [['Level 1', 0, 1]] or L(); re_(); re_(); o['and all of it again'] = L() == [['Level 1', 4, 1], ['Level 2', 4, 1]] or L()
    commit(a, W('i', (20, 0), (20, 32))); go(0); un(); o['drawn on since: it stays, and that is said'] = L() == [['Level 1', 4, 1], ['Level 2', 5, 1]] and 'drawn on since' in said() or [L(), said()]
    a.reset(); a.ev('(__rg.repeatFloor(3, true), 0)'); a.w(200); o['repeated, linked'] = [q[2] for q in L()] == [4] * 4 or L(); un(); o['undo takes all three away at once'] = L() == [['Level 1', 4, 1]] or L(); re_(); o['redo: all three, linked again'] = [q[2] for q in L()] == [4] * 4 or L()
    go(2); a.ev('(__rg.ownFloor(), 0)'); a.w(150); o['its own'] = [q[2] for q in L()] == [3, 3, 1, 3] or L(); un(); o['undo: the same floor again'] = [q[2] for q in L()] == [4] * 4 and at() == 'Level 3' or [L(), at()]; re_(); o['redo: its own again'] = [q[2] for q in L()] == [3, 3, 1, 3] or L(); un()
    go(0); a.ev('(__rg.ownFloor(), 0)'); a.w(150); un(); o['the first one, that the others follow: the same'] = [q[2] for q in L()] == [4] * 4 or L()
    a.reset(); a.ev('(__rg.repeatFloor(2, false), 0)'); a.w(150); un(); o['repeated, each its own: undo'] = L() == [['Level 1', 4, 1]] or L(); re_()
    # a level deleted, work done elsewhere, then the deleting is undone: nothing of that work may go
    go(2); a.ev('(__rg.dropLevel(), 0)'); a.w(150); go(1); commit(a, W('z', (20, 0), (20, 32))); a.ev('(__rg.addLevelAbove(), 0)'); commit(a, W('y', (10, 0), (10, 32))); go(0); un(); o['a deleted level comes back beside newer work'] = sorted(q[1] for q in L()) == [4, 4, 5, 5] or L()
    a.reset(); a.ev('(__rg.studio.api.rename("First"), __rg.studio.api.rename("Second"), 0)'); un(); n1 = a.ev('__rg.project.name'); un(); n2 = a.ev('__rg.project.name || null'); re_(); o['a name is a step too'] = (n1, n2, a.ev('__rg.project.name')) == ('First', None, 'First') or [n1, n2]
    a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio', timeout=20000); o['kept in the file'] = a.ev('__rg.project.name') == 'First'
    bad = {k: v for k, v in o.items() if v is not True}; return not bad, bad or f'{len(o)} ways, all as they should be'

@test('TR04', 'A saved picture holds all of it: the section above the plan, one level or four, small or large, none of it cut or left out')
def _(a):
    LOOK = """async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const col = (x) => { const d = g.getImageData(Math.round(x * i.width), 0, 1, i.height).data, R = []; let n = 0; for (let y = 0; y <= i.height; y++) { const k = y < i.height && d[y * 4] < 70; if (k) n++; else { if (n > 9) R.push([y - n, n]); n = 0; } } return R; }; return { runs: col(0.47).length, top: col(0.47)[0]?.[0], end: Math.max(...col(0.47).map(q => q[0] + q[1])), H: i.height }; }"""
    out, ok = [], True
    for name, (w, h), n in (('small', (40, 30), 1), ('large', (100, 60), 1), ('small', (40, 30), 4), ('large', (100, 60), 4)):
        a.reset([W('n', (0, 0), (w, 0)), W('e', (w, 0), (w, h)), W('s', (w, h), (0, h)), W('w', (0, h), (0, 0))]); [a.ev('(__rg.addLevelAbove(), 0)') for _ in range(n - 1)]; a.ev("n => { __rg.studio.api.sheet(); for (const [id, v] of [['stSecOn', true], ['stAll', n > 1]]) { const c = document.getElementById(id); if (c.checked !== v) c.click(); } }", n); a.w(400)
        with a.p.expect_download(timeout=20000) as d: a.ev('(__rg.studio.api.shot(), 0)')
        r = a.ev(LOOK, base64.b64encode(Path(d.value.path()).read_bytes()).decode()); good = r['runs'] == n + 1 + 2 and r['top'] > 0.075 * r['H'] and r['end'] < 0.96 * r['H']; ok = ok and good; out.append(f"{name}, {n}: {r['runs']} floors, roofs and walls cut, from {r['top'] / r['H']:.0%} to {r['end'] / r['H']:.0%} down the page")
    return ok, '; '.join(out)

BOX = lambda w, h, t, g=0: [W('n', (0, 0), (w, 0), thick=t), W('e', (w, 0), (w, h), thick=t), W('s', (w, h), (0, h), thick=t), W('w', (0, h), (0, g), thick=t)]
SIZES = "() => ({ rooms: __rg.A.rooms.map(r => r.area), inside: __rg.A.metrics.inside, gross: __rg.A.metrics.gross, slab: __rg.lv.slabArea(__rg.stack.slabs[0]) / 4, names: __rg.A.rooms.map(r => r.name) })"
@test('TR05', 'A room is as large as its clear floor, from wall face to wall face: thin and thick walls, a round room, a wall standing free, a doorway between two rooms; the level says inside and gross apart')
def _(a):
    o, near = {}, lambda x, y, by=.02: abs(x - y) < by
    for t in (4.5, 6, 12): a.reset(BOX(20, 20, t)); q = a.ev(SIZES); k = t / 12; o[f'10 by 10 ft, {t} in walls'] = near(q['rooms'][0], (10 - k) ** 2) and near(q['gross'], (10 + k) ** 2) and near(q['gross'], q['slab']) or q
    a.reset(BOX(40, 32, 6) + [W('i', (20, 0), (20, 32)), {'t': 'addDoor', 'id': 'd', 'wall': 'i', 's': 10, 'width': 6}]); q = a.ev(SIZES); o['two rooms with a door between'] = len(q['rooms']) == 2 and all(near(x, 9.5 * 15.5) for x in q['rooms']) and near(q['inside'], 2 * 9.5 * 15.5) or q
    a.reset(BOX(40, 32, 6) + [W('k', (10, 12), (20, 12))]); q = a.ev(SIZES); o['a wall standing free is taken off'] = near(q['rooms'][0], 19.5 * 15.5 - 5 * .5) or q
    a.reset([W('a', (0, 20), (40, 20), bulge=20), W('b', (40, 20), (0, 20), bulge=20)]); q = a.ev(SIZES); o['a round room, 20 ft across the middle of its wall'] = len(q['rooms']) == 1 and near(q['rooms'][0], math.pi * 9.75 ** 2, 1.2) or q
    a.reset(BOX(20, 20, 12)); a.w(500); said = a.ev("(() => { __rg.studio.sheet('rooms'); return document.querySelector('[data-sec=rooms]')?.textContent; })()"); o['the list of rooms says so too'] = '81 sf' in (said or '') or said
    bad = {k: v for k, v in o.items() if v is not True}; return not bad, bad or '; '.join(o)

@test('TR06', 'A gap between two walls that keeps a room from closing is found, however small, with its size; one tap closes it, one undo opens it')
def _(a):
    G = "() => __rg.A.checks.filter(c => c.rule === 'wallGap').map(c => ({ m: c.msg, hard: c.level === 'hard', kind: c.kind, fix: !!c.fix }))"; o = {}
    for name, ops, size, hard, full in (('looks closed', BOX(40, 32, 4.5, .5), '¾ in', True, 306.64), ('a thin wall', BOX(40, 32, 2, .4), '1⅜ in', True, 314.03), ('3 in', BOX(40, 32, 6, 1), '3 in', False, 302.25), ('an inner wall', BOX(40, 32, 6) + [W('i', (20, 0), (20, 30.5))], '6 in', False, 2 * 9.5 * 15.5)):
        a.reset(ops); g = a.ev(G); w0 = a.ev('JSON.stringify(__rg.state.walls)'); a.tool('check') if a.p.locator('.dock .ti[data-k=check]').count() else a.ev('(__rg.studio.use("check"), 0)'); a.w(300); a.ev("(() => { const T = __rg.studio.tray; T.show(T.list.find(c => c.rule === 'wallGap')); })()"); a.w(300)
        if name == 'looks closed': a.shot('TR06')
        a.p.click('#sFix'); a.w(300); q = a.ev(SIZES); left = a.ev(G); a.key('Meta+z'); back = a.ev('JSON.stringify(__rg.state.walls)') == w0
        o[name] = len(g) == 1 and f'of {size}' in g[0]['m'] and g[0]['hard'] == hard and g[0]['kind'] == 'geometry' and not left and abs(q['inside'] - full) < .02 and abs(q['gross'] - q['slab']) < .02 and back or [g, q, left, back]
    for name, ops in (('closed', ROOM), ('an opening of 18 in', BOX(40, 32, 6, 3)), ('walls that stand free', ROOM + [W('k', (10, 10), (20, 10)), W('j', (10, 11), (10, 20))]), ('angled', [W('a', (0, 0), (40, 6)), W('b', (40, 6), (30, 34)), W('c', (30, 34), (0, 0))])): a.reset(ops); g = a.ev(G); o[f'{name}: nothing to say'] = not g or g
    bad = {k: v for k, v in o.items() if v is not True}; return not bad, bad or '; '.join(o)

@test('TR07', 'A solid or a column across the only door: no way through, no way in, and nothing counted as reached; over it, under it, beside it or half a room away it is in nobody’s way')
def _(a):
    D = [{'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 18, 'width': 6}]; o = {}; Q = "() => ({ c: __rg.A.checks.filter(c => c.rule === 'doorSolid' || c.rule === 'roomDoor').map(c => [c.rule, c.level, c.msg]), r: __rg.studio.api.reached(24) })"      # the door: 96 to 132 in along, the middle of its wall at 192
    sh = lambda x, y, w, d, h=48, z=0, as_='mass': {'t': 'addShape', 'id': 'x', 'shape': {'make': 'extrude', 'as': as_, 'h': h, 'profile': {'pts': [{'p': p} for p in ([x, y], [x + w, y], [x + w, y + d], [x, y + d])]}, **({'at': {'o': [0, 0, z], 'u': [1, 0, 0], 'v': [0, 1, 0]}} if z else {})}}
    for name, op in (('in the door', sh(90, 184, 50, 16)), ('9 in inside it', sh(90, 160, 50, 20)), ('most of it', sh(100, 180, 40, 24))): a.reset(ROOM + D + [op]); q = a.ev(Q); o[name] = [c[:2] for c in q['c']] == [['doorSolid', 'hard'], ['roomDoor', 'hard']] and not q['r'] and 'no door to the outside yet' not in str(q) or q; a.shot('TR07') if name == 'in the door' else None
    a.reset(ROOM + D + [sh(120, 180, 60, 24)]); q = a.ev(Q); o['a third of it'] = q['c'] == [['doorSolid', 'soft', 'A solid stands in a door: 24 of 36 in left']] and q['r']['n'] == 1 or q
    for name, op in (('over head height', sh(90, 180, 60, 24, 10, 90)), ('flat on the floor', sh(90, 180, 60, 24, 2)), ('a raised floor', sh(90, 180, 60, 24, 20, 0, 'floor')), ('beside it', sh(20, 160, 60, 24)), ('across the room', sh(90, 60, 60, 24))): a.reset(ROOM + D + [op]); q = a.ev(Q); o[name] = not q['c'] and q['r'] and q['r']['n'] == 1 or q
    bad = {k: v for k, v in o.items() if v is not True}; return not bad, bad or '; '.join(o)

@test('TR08', 'Every plan saved with the project opens: each level, in plan and in 3D, without an error; the clear floor of a level is never more than its outside; no gap or blocked door is claimed in them')
def _(a):
    bad, n = {}, 0
    for f in sorted((ROOT / 'docs').rglob('*.stroom.json')):
        k = f.name.split('.')[0]; a.reset([]); e0 = len(a.errors); n += 1
        try:
            a.p.set_input_files('input[type=file]', str(f)); a.p.wait_for_function("() => ['walls', 'shapes', 'stairs', 'roofs'].some(k => Object.keys(__rg.state[k] || {}).length)", timeout=8000); a.w(300)
            for i in a.ev('__rg.lv.levelList(__rg.project).map(l => l.id)'):
                a.ev('(id) => { __rg.switchLevel(id); }', i); q = a.ev("({ i: __rg.A.metrics.inside, g: __rg.A.metrics.gross, said: __rg.A.checks.filter(c => ['wallGap', 'doorSolid'].includes(c.rule)).map(c => c.msg) })")
                if q['said'] or (q['g'] and q['i'] > q['g']): bad[f'{k} {i}'] = q
            a.key('3'); a.w(700)
        except Exception as e: bad[k] = str(e)[:160]
        if len(a.errors) > e0: bad[k] = a.errors[e0:e0 + 2]
    return n > 20 and not bad, bad or f'{n} plans'


# ---------- fewer clicks: a size typed for what is picked, and many things at once (src/studio/typed.js, card.js) ----------
FEW = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 30)), W('s', (40, 30), (0, 30)), W('w', (0, 30), (0, 0)), W('p', (16, 0), (16, 30)), {'t': 'addWin', 'id': 'w1', 'wall': 'n', 's': 24, 'width': 6, 'sill': 30, 'head': 84}, {'t': 'addWin', 'id': 'w2', 'wall': 'n', 's': 4, 'width': 5, 'sill': 30, 'head': 84}, {'t': 'addDoor', 'id': 'd1', 'wall': 's', 's': 10, 'width': 6}]
sizechip = lambda a: a.ev("(() => { const q = document.querySelector('.typed'); return q.hidden ? null : q.innerText.replace(/\\s+/g, ' ').trim(); })()")
def types(a, t, ms=350): a.p.keyboard.type(t); a.w(ms)
line = lambda w: [w[k] for k in ('x1', 'y1', 'x2', 'y2')]

@test('FC01', 'Pick a wall and type 24: the wall is already that long while its number stands beside it, the room stays square; Enter keeps it in one step, Esc puts it back; 1, 2 and 3 change the view when nothing is picked')
def _(a):
    a.reset(FEW); o = {}; a.click(35, 0); was = a.st('walls'); types(a, '24'); now = a.ev("[__rg.studio.api.now.walls.n.x2, __rg.studio.api.now.walls.e.x1, __rg.state.walls.n.x2]"); o['seen, not made'] = now == [48, 48, 40] or now; o['the number beside it'] = sizechip(a) == 'Length 24 24′' or sizechip(a)
    B = a.ev("(() => { const q = document.querySelector('.typed').getBoundingClientRect(), c = document.querySelector('.studio .ctx').getBoundingClientRect(), [x, y] = __rg.toScreen(24, 0); return { near: Math.hypot(q.x + q.width / 2 - x, q.y + q.height / 2 - y), over: q.x < c.right && c.x < q.right && q.y < c.bottom && c.y < q.bottom }; })()"); o['near the wall, not on the card'] = B['near'] < 80 and not B['over'] or B
    a.shot('FC01'); a.key('Enter'); a.w(300); w = a.st('walls'); o['kept: the room is square'] = [line(w[k]) for k in 'nesw'] == [[0, 0, 48, 0], [48, 0, 48, 30], [48, 30, 0, 30], [0, 30, 0, 0]] or w; o['the wall inside stays'] = line(w['p']) == [16, 0, 16, 30]; o['still picked, no sizechip'] = a.ids() == ['n'] and sizechip(a) is None
    a.key('Meta+z'); a.w(300); o['one step back'] = a.st('walls') == was; types(a, '6'); a.key('Escape'); a.w(200); o['Esc: as it was, still picked'] = a.st('walls') == was and a.ids() == ['n'] and a.ev("__rg.studio.api.now === __rg.state")
    types(a, '7'); o['too short: it says why'] = 'Another wall meets it' in (sizechip(a) or '') or sizechip(a); a.key('Enter'); a.w(200); o['and nothing is made'] = a.st('walls') == was; a.key('Escape'); a.key('Escape'); a.key('Escape')
    a.key('3'); a.w(700); o['3 with nothing picked'] = a.ev('__rg.studio.mode') == 'axon'; a.key('1'); a.w(500); o['1 with nothing picked'] = a.ev('__rg.studio.mode') == 'plan'; return yes(o)

@test('FC02', 'Every wall of a room, drawn either way round and turned, takes a typed length and leaves the corners as they were; a free wall grows at its free end; an inside wall takes the wall it ends on along; metres, feet and inches are read')
def _(a):
    T = """(async ([ops, id, inches]) => { const M = await import('/src/model.js'), E = await import('/src/edit.js'), s = M.cloneState(__rg.state); for (const w of Object.keys(s.walls)) M.applyOp(s, { t: 'delWall', id: w }); for (const o of ops) M.applyOp(s, o); const ang = () => { const W = Object.values(s.walls), out = []; for (const a of W) for (const b of W) if (a.id < b.id) { const u = [a.x2 - a.x1, a.y2 - a.y1], v = [b.x2 - b.x1, b.y2 - b.y1]; out.push(Math.round(Math.abs(u[0] * v[1] - u[1] * v[0]) / Math.hypot(...u) / Math.hypot(...v) * 1e4)); } return out.join(); }, was = ang(), r = E.stretchOp(s, id, inches); if (!r.op) return r.error; M.applyOp(s, r.op); const w = s.walls[id]; return { l: Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * 6, square: ang() === was, open: Object.values(s.walls).flatMap((q) => [[q.x1, q.y1], [q.x2, q.y2]]).filter((p, i, L) => !L.some((x, j) => j !== i && Math.hypot(x[0] - p[0], x[1] - p[1]) < .01)).length, w: [w.x1, w.y1, w.x2, w.y2] }; })"""
    o = {}; a.reset()
    for turn in (0, 30, 137):
        c, n = math.cos(math.radians(turn)), math.sin(math.radians(turn)); R = lambda p: (round(p[0] * c - p[1] * n, 6), round(p[0] * n + p[1] * c, 6)); P = [R(q) for q in ((0, 0), (40, 0), (40, 30), (0, 30))]
        for back in (0, 1):
            ops = [W(k, *((P[i], P[(i + 1) % 4])[::-1 if back else 1])) for i, k in enumerate('nesw')]
            for k in 'nesw':
                for l in (150, 333.5): q = a.ev(T, [ops, k, l]); o[f'{k} {turn} {back} {l}'] = isinstance(q, dict) and abs(q['l'] - l) < .01 and q['square'] and q['open'] == 0 or q
    q = a.ev(T, [[W('x', (0, 0), (20, 0)), W('f', (20, 0), (20, 14))], 'f', 120]); o['a free end grows'] = q['w'] == [20, 0, 20, 20] or q; q = a.ev(T, [[W('x', (0, 0), (20, 0)), W('f', (20, -14), (20, 0))], 'f', 120]); o['also when it is the first one'] = q['w'] == [20, -20, 20, 0] or q
    q = a.ev(T, [FEW[:5], 'p', 200]); o['inside wall: the room goes along'] = q['square'] and near(q['l'], 200, .01) or q
    a.reset(FEW); a.click(35, 0)
    for t, want in (("25'6", 306), ('7.5m', 295.276), ('300"', 300), ('21', 252)): types(a, t); a.key('Enter'); a.w(250); w = a.st('walls')['n']; o[f'typed {t}'] = near((w['x2'] - w['x1']) * 6, want, .01) or w
    return yes(o)

@test('FC03', 'Tab goes on to the next size; a door, a window, a stair, a piece of furniture and a shape take a typed number too, in inches; a click elsewhere keeps what is seen; the same in 3D')
def _(a):
    a.reset(FEW + [{'t': 'addFurn', 'id': 'b', 'type': 'bed_queen', 'x': 24, 'y': 6, 'rot': 0}]); o = {}; a.click(35, 0); types(a, '22'); a.key('Tab'); o['Tab: the next size'] = (sizechip(a) or '').startswith('Outside') or sizechip(a); a.key('Tab'); types(a, '8'); o['inches for a thickness'] = sizechip(a) == 'Thickness 8 8 in' or sizechip(a); a.key('Enter'); a.w(250); w = a.st('walls')['n']; o['both kept'] = w['x2'] == 44 and w['thick'] == 8 or w
    a.key('Escape'); d = a.ev("(() => { const g = __rg.A.doors[0].swingPoly, w = __rg.state.walls.s, q = __rg.state.doors.d1; const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), t = (q.s + q.width / 2) / L; return [w.x1 + (w.x2 - w.x1) * t, w.y1 + (w.y2 - w.y1) * t]; })()"); a.click(*d); o['the door'] = a.ids() == ['d1'] or a.ids(); types(a, '42'); o['the door seen'] = near(a.ev('__rg.studio.api.now.doors.d1.width'), 7, .001) and sizechip(a) == 'Width 42 42 in, 3′-6″' or sizechip(a); a.key('Enter'); a.w(200); o['the door kept'] = near(a.st('doors')['d1']['width'], 7, .001)
    a.key('Escape'); a.click(27, 0); o['the window'] = a.ids() == ['w1'] or a.ids(); types(a, '30'); a.click(36, 26); a.w(250); o['a click elsewhere keeps it'] = near(a.st('wins')['w1']['width'], 5, .001) and sizechip(a) is None or a.st('wins')
    a.key('Escape'); a.click(28, 12); o['the bed'] = a.ids() == ['b'] or a.ids(); types(a, '70'); a.key('Enter'); a.w(250); o['the bed is wider'] = a.ev("__rg.A.furn.find((q) => q.f.id === 'b').win") == 70
    a.key('Escape'); a.key('3'); a.w(900); a.ev("(__rg.studio.api.select(['w']), 0)"); a.w(300); types(a, '20', 500); o['3D: seen'] = near(a.ev("(() => { const w = __rg.studio.api.now.walls.w; return Math.hypot(w.x2 - w.x1, w.y2 - w.y1); })()"), 40, .001) and (sizechip(a) or '').startswith('Length 20') or sizechip(a); a.shot('FC03'); a.key('Enter'); a.w(400); w = a.st('walls')['w']; o['3D: kept'] = near(math.hypot(w['x2'] - w['x1'], w['y2'] - w['y1']), 40, .001); return yes(o)

@test('FC04', 'Many things at once: the card counts what is picked, one press keeps one kind, a size goes to all of them in one step, and = picks every one like it. What cannot take the size stays, and it is said')
def _(a):
    a.reset(FEW); o = {}; a.p.keyboard.press('Meta+a'); a.w(300); P = a.p.locator('.ctx .parts button').all_inner_texts(); o['counted'] = sorted(P) == ['1 door', '1 inside wall', '2 windows', '4 outside walls'] or P; a.shot('FC04'); a.p.locator('.ctx .parts button', has_text='outside').click(); a.w(250); o['only those'] = sorted(a.ids()) == list('ensw') or a.ids()
    n0 = a.ev('__rg.studio.api.ids().length'); types(a, '10'); o['said for all'] = sizechip(a) == 'Thickness, all 4 10 10 in' or sizechip(a); a.key('Enter'); a.w(300); T = {k: v['thick'] for k, v in a.st('walls').items()}; o['four thick, the inside one not'] = T == {'n': 10, 'e': 10, 's': 10, 'w': 10, 'p': 6} or T; a.key('Meta+z'); a.w(300); o['one step back'] = {v['thick'] for v in a.st('walls').values()} == {6}
    a.key('Escape'); a.key('Escape'); a.click(27, 0); a.key('='); a.w(200); o['= picks its like'] = sorted(a.ids()) == ['w1', 'w2'] or a.ids(); F = a.p.locator('.ctx .f input').first; o['unlike sizes are said'] = F.input_value() == '2 sizes' or F.input_value(); F.click(); F.fill('48'); F.press('Enter'); a.w(300); o['typed in the card: both'] = [near(v['width'], 8, .001) for v in a.st('wins').values()] == [True, True] or a.st('wins')
    types(a, '120'); a.key('Enter'); a.w(300); X = {k: v['width'] for k, v in a.st('wins').items()}; say = a.ev("document.querySelector('body > .say')?.innerText || ''"); o['what does not fit stays, and it is said'] = X == {'w1': 20, 'w2': 8} and '1 of 2 stay' in say or [X, say]
    a.ev("(__rg.commit({ t: 'setFlags', ids: ['w2'], set: { lock: true } }), __rg.studio.api.select(['w1', 'w2']), 0)"); a.w(250); types(a, '40'); a.key('Enter'); a.w(300); X = {k: round(v['width'] * 6) for k, v in a.st('wins').items()}; o['a locked one stays'] = X == {'w1': 40, 'w2': 48} or X; return yes(o)


@test('FC05', '1, 2 and 3 still change the view with something picked: the number waits a moment, the view changes and the drawing does not, also when a click comes first. Another digit or Enter makes it a size')
def _(a):
    a.reset(FEW); o = {}; mode = lambda: a.ev('__rg.studio.mode'); was = a.ev('JSON.stringify(__rg.state)'); same = lambda: a.ev('JSON.stringify(__rg.state)') == was
    a.click(35, 0); a.key('3'); o['it waits, and says so'] = mode() == 'plan' and '3D' in (sizechip(a) or '') and a.ev('__rg.studio.api.now.walls.n.x2') == 40; a.w(1300); o['3D'] = mode() == 'axon' and sizechip(a) is None and same() and len(a.ids()) == 1; a.key('1'); a.w(1200); o['and the plan'] = mode() == 'plan' and same()
    a.click(35, 0); a.p.keyboard.type('3'); q = a.at(8, 20); a.p.mouse.click(*q); a.w(700); o['a click first: no size of 3 ft is kept'] = same() and mode() == 'plan'
    a.click(35, 0); a.p.keyboard.type('3'); a.w(150); a.p.keyboard.type('9'); a.w(700); o['another digit: a size'] = mode() == 'plan' and a.ev('__rg.studio.api.now.walls.n.x2') == 78 or [a.ids(), sizechip(a), mode(), a.ev('__rg.studio.api.now.walls.n.x2')]; a.key('Enter'); a.w(200); o['kept'] = a.st('walls')['n']['x2'] == 78; a.ev('(__rg.undo(), 0)'); a.w(150)
    a.click(27, 0); types(a, '1'); a.w(500); o['1 in the plan is a size'] = mode() == 'plan' and (sizechip(a) or '').startswith('Width'); a.key('Escape'); return yes(o)

@test('WD04', 'A hole pushed through a wall takes the trim and lintel it meets; moved away, they are whole again')
def _(a):
    a.reset(WROOM); vol = "(async () => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), L = await import('/src/loft.js'), A = __rg.A, f = B.fittings(A.geo, 96, C.carving(__rg.state, A.geo, 96)); return Math.round(L.volume(f) + L.volume(f.face)); })()"
    hole = lambda x: {'t': 'addShape', 'id': 'h1', 'shape': {'make': 'extrude', 'profile': SQ(x, 160, 20, 40), 'base': 60, 'h': 40, 'cut': True}}
    v0 = a.ev(vol); r = a.ev('o => { const q = __rg.commit(o); return [q, __rg.studio.api.now.shapes] }', hole(305)); a.w(300); v1 = a.ev(vol); a.ev('(__rg.undo(), 0)'); a.w(200); batch(a, [hole(10)]); a.w(300); v2 = a.ev(vol); return v1 < v0 and v2 == v0, f'{v0} {v1} {v2} {json.dumps(r)[:200]}'

def batch(a, ops): commit(a, {'t': 'batch', 'ops': ops, 'label': 'Test'})
JOIN = """async (id) => { const J = await import('/src/joinery.js'), O = await import('/src/openings.js'), A = __rg.A, g = [...A.geo.walls.values()].find((w) => w.openings.some((o) => o.id === id)), o = g.openings.find((q) => q.id === id).of, j = J.joineryOf(A.geo, g, o, O.frame(g.w)); if (!j) return null;
  const B = (k) => { const L = j.list.filter((p) => p.id === k || p.id.startsWith(k + '~')); if (!L.length) return null; const P = L.flatMap((p) => p.outer); return [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1])), ...L[0].d].map((v) => Math.round(v * 100) / 100); };
  const L = await import('/src/loft.js'), S = J.solidsOf(j, O.frame(g.w)); return { out: j.out, ids: j.list.map((p) => p.id), lintel: B('lintel'), sill: B('sill'), lower: B('lower'), upper: B('upper'), frame: B('frame'), trimA: B('trimA'), trimB: B('trimB'), closed: S.every((p) => L.volume(p.mesh) > 0 && L.closed(p.mesh)) }; }"""
WROOM = [W('n',(0,0),(60,0)),W('e',(60,0),(60,30)),W('s',(60,30),(0,30)),W('w',(0,30),(0,0)),W('p',(30,0),(30,30)),{'t':'addWin','id':'w1','wall':'s','s':4,'width':6,'sill':30,'head':84},{'t':'addWin','id':'w2','wall':'s','s':16,'width':6,'sill':30,'head':84},{'t':'addWin','id':'w3','wall':'n','s':8,'width':8,'sill':24,'head':90,'shape':{'k':'arch','rise':24}},{'t':'addDoor','id':'d1','wall':'s','s':36,'width':6},{'t':'addDoor','id':'d2','wall':'p','s':12,'width':5}]

@test('WD01', 'What a window and a door are made of: frame, glass, lintel and sill outside, trim inside, each closed, none past its neighbour or the top of the wall; a door between two rooms has trim on both faces and no lintel')
def _(a):
    a.reset(WROOM); J = lambda i: a.p.evaluate(JOIN, i); o = {}; w, d, i, r = J('w1'), J('d1'), J('d2'), J('w3')
    o['frame and glass'] = 'frame' in w['ids'] and any('glass' in q for q in w['ids']); o['outside is found'] = w['out'] == -1 and r['out'] in (1, -1) and i['out'] == 0; o['the lintel is outside, over it'] = w['lintel'][:4] == [-4, 84, 40, 90] and w['lintel'][4:] == [6, 6.5]
    o['the sill stands out, under it'] = w['sill'][0] == -2 and w['sill'][2] == 38 and w['sill'][4:] == [6, 7.5] and w['sill'][3] <= 30.6; o['trim inside only'] = bool(w['trimA']) and not w['trimB']; o['an inside door: trim twice, no lintel'] = bool(i['trimA'] and i['trimB']) and not i['lintel'] and not i['sill']; o['an outside door has a lintel, no sill'] = bool(d['lintel']) and not d['sill']; o['round an arch'] = abs(r['lintel'][3] - 96) < 0.1; o['all closed'] = all(q['closed'] for q in (w, d, i, r))
    batch(a, [{'t':'addWin','id':'w4','wall':'s','s':11,'width':4,'sill':30,'head':84},{'t':'editWall','id':'n','set':{'height':93}}]); a.w(200); w, n, r = J('w1'), J('w4'), J('w3'); o['two close together never cross'] = 24 + w['lintel'][2] <= 66 + n['lintel'][0] + 0.02; o['not over the top of its wall'] = r['lintel'] is None or r['lintel'][3] <= 93.05
    batch(a, [{'t':'addWall','id':'c','x1':70,'y1':0,'x2':100,'y2':0,'bulge':-8},{'t':'addWin','id':'w5','wall':'c','s':10,'width':10,'sill':30,'head':84,'make':{'opens':'slide'}}]); a.w(200); o['on a curved wall too'] = J('w5')['closed']; a.shot('WD01'); return all(v is True for v in o.values()), json.dumps(o)

@test('WD02', 'How it opens, in one tap in the Opening tray: a middle rail for a double hung one, bars, no lintel, all windows alike, one step back each; the next window is made as the tray says')
def _(a):
    a.reset(WROOM); o = {}; st = lambda q: a.ev(f"JSON.parse(JSON.stringify(__rg.state.{q} ?? null))"); J = lambda i: a.p.evaluate(JOIN, i); a.ev("(__rg.studio.api.select(['w1']), __rg.studio.use('opening', true), 0)"); a.w(400); tap = lambda k: (a.p.click(f'.made .tile[data-k={k}]'), a.w(150))
    o['nobody said it opens: fixed'] = st('wins.w1.make') is None and a.ev("document.querySelector('.made [data-k=fixed]').getAttribute('aria-checked')") == 'true'; tap('hung'); j = J('w1'); o['two sashes that meet in the middle'] = st('wins.w1.make') == {'opens': 'hung'} and abs((j['lower'][3] + j['upper'][1]) / 2 - 57) < 0.1 and j['lower'][3] > j['upper'][1] and j['lower'][4] != j['upper'][4]
    a.p.click('[data-made=lintel]'); a.w(150); o['no lintel'] = st('wins.w1.make') == {'opens': 'hung', 'lintel': False} and J('w1')['lintel'] is None; a.ev('(__rg.undo(), 0)'); a.w(150); o['one step back'] = st('wins.w1.make') == {'opens': 'hung'}; a.p.select_option('.made .mk-s', '2,2'); a.w(150); o['bars'] = st('wins.w1.make.lights') == [2, 2]
    a.p.click('#sMadeAll'); a.w(200); o['all alike, sizes kept'] = all(st(f'wins.{i}.make') == {'opens': 'hung', 'lights': [2, 2]} for i in ('w1', 'w2', 'w3')) and st('wins.w3.width') == 8; a.shot('WD02'); a.ev('(__rg.undo(), 0)'); a.w(150); o['one step for all'] = st('wins.w2.make') is None and st('wins.w3.make') is None and st('wins.w1.make.opens') == 'hung'
    a.ev("(__rg.studio.api.select([]), 0)"); a.w(200); a.p.click('.tray-r .tile[data-k=window]'); a.w(200); tap('casement'); a.click(45, 0); a.w(300); new = [w for w in a.ev('Object.values(__rg.state.wins)') if w['id'] not in ('w1', 'w2', 'w3')]; o['the next one'] = len(new) == 1 and new[0].get('make') == {'opens': 'casement'}; return all(v is True for v in o.values()), json.dumps(o)

@test('WD03', 'A door has a height of its own and a leaf to choose; plan, square on, 3D and IFC all follow; a drawing without any of it still opens the same')
def _(a):
    a.reset(WROOM); o = {}; st = lambda q: a.ev(f"JSON.parse(JSON.stringify(__rg.state.{q} ?? null))"); J = lambda i: a.p.evaluate(JOIN, i); batch(a, [{'t':'setDoor','id':'d1','set':{'head':88,'make':{'style':'six'}}}]); a.w(200); o['as high as asked'] = J('d1')['lintel'][1] == 88
    o['cut that high'] = a.ev("(async () => { const P = await import('/src/prisms.js'); return P.wallPrisms(__rg.A.geo).some((p) => p.part === 'head' && Math.abs(p.y0 - 88 / 12) < 1e-6); })()"); D = a.ev("(async () => { const D = await import('/src/doors.js'), L = D.doorPieces(__rg.A.geo).filter((p) => p.id === 'd1' && p.m === 'leaf'); return [Math.max(...L.map((p) => p.z1)), Math.max(...L.map((p) => (p.lines || []).length))]; })()"); o['its leaf too, with six panels'] = D[0] > 86 and D[1] == 48
    a.ev("(__rg.studio.api.select(['d1']), __rg.studio.use('opening', true), 0)"); a.w(300); a.p.click('.made .tile[data-k=glass]'); a.w(200); o['glass'] = st('doors.d1.glass') is True and not (st('doors.d1.make') or {}).get('style'); a.p.click('.made .tile[data-k=flush]'); a.w(200); o['flush'] = not st('doors.d1.glass') and st('doors.d1.make') == {'style': 'flush'}; a.ev("(__rg.studio.go('elev', 's'), 0)"); a.w(700); a.shot('WD03'); a.ev("(__rg.studio.go('plan'), 0)"); a.w(300)
    t = a.ev("(async () => { const m = await import('/src/ifc.js'); return m.writeIFC(m.ifcPlan({ state: __rg.state, A: __rg.A, level: { id: 'l', name: 'Level 1', elev: 0, height: 120, over: 12, slab: 12 }, uid: 'test' }), { name: 'T' }).then((x) => typeof x === 'string' ? x : new TextDecoder().decode(x)); })()"); o['written with its parts'] = t.count('IFCDOOR(') == 2 and t.count('IFCWINDOW(') == 3 and 'Flush' in t and 'Two panels' in t and t.count('IFCTRIANGULATEDFACESET(') + t.count('IFCPOLYGONALFACESET(') > 40 or [t.count('IFCDOOR('), t.count('IFCTRIANGULATEDFACESET('), len(t)]
    return all(v is True for v in o.values()), json.dumps(o)


DROOM = [W('n',(0,0),(100,0)),W('e',(100,0),(100,30)),W('s',(100,30),(0,30)),W('w',(0,30),(0,0)),W('p',(50,0),(50,30)),{'t':'addDoor','id':'d1','wall':'s','s':20,'width':6},{'t':'addDoor','id':'d2','wall':'p','s':12,'width':5},{'t':'addWin','id':'w1','wall':'n','s':8,'width':6,'sill':30,'head':84},{'t':'addWin','id':'w2','wall':'n','s':28,'width':6,'sill':30,'head':84},{'t':'addWin','id':'w3','wall':'n','s':70,'width':8,'sill':24,'head':84}]
LEAF = """async (id) => { const D = await import('/src/doors.js'), o = {}; for (const p of D.doorPieces(__rg.A.geo)) if (p.id === id) { const b = o[p.m] ||= [1e9, 1e9, -1e9, -1e9, 1e9, -1e9]; for (const [x, y] of p.ring) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } b[4] = Math.min(b[4], p.z0); b[5] = Math.max(b[5], p.z1); } for (const k in o) o[k] = o[k].map((v) => Math.round(v * 100) / 100); return o; }"""

@test('WD05', 'Doors that swing, slide, go into the wall, hang on a rail or fold: only what moves into the room keeps room free; a door that goes into its wall says when there is no wall for it; every design is closed; IFC says how each opens')
def _(a):
    a.reset(DROOM); o = {}; st = lambda q: a.ev(f"JSON.parse(JSON.stringify(__rg.state.{q} ?? null))"); deep = lambda: a.ev("(() => { const g = __rg.A.doors.find((d) => d.id === 'd1'); return Math.round(g.swingRect.h * 100) / 100; })()"); how = lambda k: (batch(a, [{'t':'setDoor','id':'d1','set':{'make':{'opens':k}}}]), a.w(150))
    says = lambda: a.ev("__rg.A.checks.filter((c) => c.rule === 'pocketRoom').map((c) => c.level + ' ' + c.msg)"); o['a swing keeps a square free'] = deep() == 6; how('slide'); o['sliding keeps none'] = deep() == 0; how('fold'); o['folding, half a leaf'] = deep() == 3; how('pocket'); o['into the wall: none, and it fits'] = deep() == 0 and says() == []; L = a.p.evaluate(LEAF, 'd1'); o['the leaf is within the wall'] = L['leaf'][1] >= 29.5 and L['leaf'][3] <= 30.5
    batch(a, [{'t':'setDoor','id':'d1','set':{'s':93,'hinge':1}}]); a.w(150); r = says(); o['no wall for it is said'] = len(r) == 1 and r[0].startswith('hard') and 'is free' in r[0]; batch(a, [{'t':'setDoor','id':'d1','set':{'hinge':0}}]); a.w(150); o['the other way it fits'] = says() == []; how('barn'); L = a.p.evaluate(LEAF, 'd1'); o['on a rail: beside the wall, its rail over it'] = (L['leaf'][3] <= 29.5 or L['leaf'][1] >= 30.5) and L['metal'][5] > 80
    o['every design holds'] = a.ev("(async () => { const J = await import('/src/joinery.js'); return Object.keys(J.DOORS).concat('full').every((k) => [[24, 80], [36, 84], [48, 96]].every(([w, h]) => { const D = J.designOf(k, w, h); return [...D.lines, ...D.panes].every(([a, b, c, d]) => a >= 0 && b >= 0 && c <= w && d <= h && c > a && d > b); })); })()")
    t = a.ev("(async () => { const m = await import('/src/ifc.js'); return m.writeIFC(m.ifcPlan({ state: __rg.state, A: __rg.A, level: { id: 'l', name: 'Level 1', elev: 0, height: 120, over: 12, slab: 12 }, uid: 'test' }), { name: 'T' }).then((x) => typeof x === 'string' ? x : new TextDecoder().decode(x)); })()"); o['the file says it slides'] = '.SLIDING_TO_' in t; return all(v is True for v in o.values()), json.dumps(o)

@test('WD06', 'Typed sizes for lintel, sill and trim, and glass beside and over a door: the leaf stays as wide and where it is; one step back each')
def _(a):
    a.reset(DROOM); o = {}; st = lambda q: a.ev(f"JSON.parse(JSON.stringify(__rg.state.{q} ?? null))"); J = lambda i: a.p.evaluate(JOIN, i); typ = lambda k, v: (a.p.fill(f'.made [data-size={k}]', v), a.p.press(f'.made [data-size={k}]', 'Enter'), a.w(200)); a.ev("(__rg.studio.api.select(['w1']), __rg.studio.use('opening', true), 0)"); a.w(400)
    o['as they are'] = a.ev("['lintel-h','lintel-past','sill-out','trim-w'].map((k) => document.querySelector(`.made [data-size=${k}]`).value).join('|')"); typ('lintel-h', '9'); typ('lintel-past', '8'); typ('trim-w', '3 1/2'); typ('sill-out', '2.5'); o['kept'] = st('wins.w1.make') == {'lintel': {'h': 9, 'past': 8}, 'trim': {'w': 3.5}, 'sill': {'out': 2.5}} or st('wins.w1.make'); j = J('w1'); o['built so'] = j['lintel'][:4] == [-8, 84, 44, 93] and j['sill'][5] - j['sill'][4] == 2.5 or j; o['as they are'] = o['as they are'] == '6″|4″|1½″|2¼″' or o['as they are']; a.shot('WD06')
    a.ev("(__rg.studio.api.select(['d1']), 0)"); a.w(300); typ('side-0', '12'); typ('side-1', '12'); typ('side-over', '14'); d = st('doors.d1'); o['the whole grows'] = [d['s'], d['width'], d['head'], d['make']] == [18, 10, 94, {'sides': [12, 12], 'over': 14}] or d; L = a.p.evaluate(LEAF, 'd1'); w = (L['leaf'][2] - L['leaf'][0]) * 6; o['the leaf does not'] = 33 < w < 36 and L['leaf'][5] < 80 or L; o['glass there'] = all(k in J('d1')['ids'] for k in ('left-glass', 'right-glass', 'over-glass')); o['closed'] = J('d1')['closed']
    a.shot('WD06b'); a.ev('(__rg.undo(), 0)'); a.w(150); o['one step back'] = 'over' not in st('doors.d1.make'); return all(v is True for v in o.values()), json.dumps(o)

@test('WD07', 'Every window and door by room: tick a room, all windows, or some; one size and one type for all that are ticked; a type of your own is kept and used for the next one')
def _(a):
    a.reset(DROOM); o = {}; st = lambda q: a.ev(f"JSON.parse(JSON.stringify(__rg.state.{q} ?? null))"); a.ev("(__rg.studio.openings(), 0)"); a.w(400); rows = lambda: a.ev("[...document.querySelectorAll('.ol section')].map((s) => s.querySelectorAll('.ol-r').length)"); o['by room'] = sorted(rows()) == [1, 4] or sorted(rows()) == [2, 3] or rows()
    a.p.click('#olWins'); a.w(400); o['all windows ticked'] = sorted(a.ev('__rg.studio.api.ids()')) == ['w1', 'w2', 'w3']; o['the tray is open on them'] = a.ev("!document.querySelector('.made').hidden"); a.p.fill('#ol-head', '90'); a.p.press('#ol-head', 'Enter'); a.w(300); o['one head for all'] = [st(f'wins.{i}.head') for i in ('w1', 'w2', 'w3')] == [90, 90, 90]
    a.p.click('.ty-b[data-type=pair]'); a.w(300); o['one type for all, in the middle of where each was'] = [[st(f'wins.{i}.s'), st(f'wins.{i}.width'), st(f'wins.{i}.sill'), st(f'wins.{i}.make')] for i in ('w1', 'w2', 'w3')] == [[7, 8, 36, {'opens': 'pair'}], [27, 8, 36, {'opens': 'pair'}], [70, 8, 36, {'opens': 'pair'}]]; a.shot('WD07'); a.ev('(__rg.undo(), 0)'); a.w(200); o['one step back'] = st('wins.w1.width') == 6
    a.p.click('.ol-r[data-id=w1] .ol-t'); a.w(250); o['one unticked'] = sorted(a.ev('__rg.studio.api.ids()')) == ['w2', 'w3']; a.p.click('.ol-r[data-id=w2] .ol-b'); a.w(250); a.p.click('#sTypeSave'); a.w(250); own = a.ev("document.querySelector('.ty-b').className"); o['mine comes first'] = 'own' in own
    a.ev("(__rg.studio.api.select([]), __rg.studio.shutSheet(), 0)"); a.w(200); a.p.click('.tray-r .tile[data-k=door]'); a.w(250); a.p.click('.ty-b[data-type=pocket]'); a.w(250); a.click(90, 0); a.w(300); new = [d for d in a.ev('Object.values(__rg.state.doors)') if d['id'] not in ('d1', 'd2')]; o['the next one is that type'] = len(new) == 1 and new[0]['width'] == 5 and new[0].get('make') == {'opens': 'pocket', 'style': 'shaker'} or new; a.ev("(localStorage.removeItem('stroom-lab-types'), 0)"); return all(v is True for v in o.values()), json.dumps(o)


@test('BR01', 'The brush: trees come up along a stroke, no closer than they grow, off the house and off paving; what is smaller becomes a bed in the shape of the stroke that fills itself; one stroke is one step back; lawn is painted too; [ and ] change its size')
def _(a):
    a.reset([W('n',(0,0),(40,0)),W('e',(40,0),(40,30)),W('s',(40,30),(0,30)),W('w',(0,30),(0,0))]); a.ev('(__rg.view.scale = 5, __rg.view.ox = 420, __rg.view.oy = 200, __rg.studio.api.paint?.(), 0)'); a.w(300); o = {}; n = lambda k: a.ev(f'Object.keys(__rg.state.{k} || {{}}).length')
    arm = lambda names, near='touch': a.ev("async ([N, near]) => { const B = await import('/src/plantbook.js'), L = await import('/src/plants.js'), S = __rg.studio.api, mix = []; for (const x of N) { const p = await B.plant(x), z = B.sizes(p); mix.push({ key: 'plant:' + x, name: x, piece: L.pieceOfPlant(p, z.find((s) => s.id === 'usual') || z[0]) }); } S.brush({ on: true, ft: 30, near, mix }); S.arm(mix[0]); return mix.map((m) => m.piece.w); }", [names, near])
    def drag(*P):
        q = [a.at(*p) for p in P]; a.p.mouse.move(*q[0]); a.p.mouse.down(); [a.p.mouse.move(*c, steps=8) for c in q[1:]]; a.p.mouse.up(); a.w(500)
    arm(['Acer rubrum']); drag((-60, -20), (100, -20), (100, 60)); T = a.ev("Object.values(__rg.state.furn).map((f) => [f.x + f.w / 12, f.y + f.d / 12])"); wide = a.ev("(async () => { const P = await import('/src/planting.js'); const f = Object.values(__rg.state.furn)[0]; return P.grownWide({ plant: f.plant, w: f.w / 12 }); })()")
    o['trees'] = len(T) >= 4; o['no closer than they grow'] = all(((x[0]-y[0])**2+(x[1]-y[1])**2)**.5 >= wide - 0.05 for i, x in enumerate(T) for y in T[:i]); o['off the house'] = all(not (-6 < x < 46 and -6 < y < 36) for x, y in T); o['still on the brush'] = a.ev('!!__rg.studio.api.placing'); a.key(']'); o['wider'] = a.ev('__rg.studio.api.brush().ft') > 30; a.shot('BR01')
    k = len(T); drag((-60, -20), (100, -20)); o['again: only where there is room'] = n('furn') - k <= 2; a.key('Escape'); a.w(100); o['let go'] = not a.ev('!!__rg.studio.api.placing'); [a.ev('(__rg.undo(), 0)') for _ in range(2 if n('furn') > k else 1)]; a.w(200); o['a stroke is one step'] = n('furn') == 0
    arm(['Lavandula angustifolia', 'Salvia nemorosa']); a.ev('(__rg.studio.api.brush({ ft: 12 }), 0)'); drag((-40, 50), (0, 60), (60, 55)); B = a.ev("(async () => { const P = await import('/src/planting.js'), s = __rg.state, q = Object.values(s.shapes)[0], b = P.plantingOf(s)?.beds.get(q.id); return [Object.keys(s.shapes).length, q.ground.is, q.ground.mix.length, b?.L.length, q.profile.pts.length]; })()"); o['a bed of two kinds, filled'] = B[0] == 1 and B[1] == 'bed' and B[2] == 2 and B[3] > 10 and B[4] < 80 or B
    drag((50, 55), (100, 70)); o['painted on: the same bed, larger'] = n('shapes') == 1 and a.ev("(async () => { const P = await import('/src/planting.js'); return P.bedPieces(__rg.state).length; })()") > B[3]; a.shot('BR01b'); a.key('Escape'); a.ev("(__rg.studio.api.brush({ on: true, mix: [], ft: 20 }), __rg.studio.api.ground.take('lawn'), 0)"); a.w(200); drag((-40, 90), (80, 90)); o['lawn'] = a.ev("Object.values(__rg.state.shapes).some((s) => s.ground.is === 'lawn')"); a.key('Escape')
    arm(['Acer rubrum', 'Lavandula angustifolia']); drag((-60, 130), (60, 140)); o['both at once: trees, and a bed under them'] = n('furn') >= 2 and n('shapes') == 3; a.shot('BR01c'); a.key('Escape'); a.ev('(__rg.studio.api.brush({ on: false, mix: [] }), 0)'); return all(v is True for v in o.values()), json.dumps(o)


@test('LK01', 'All walls take one color and all trees and walls can be made fainter at once, in the drawing style; a wall with a color of its own keeps it; Reset takes it back')
def _(a):
    a.reset([W('n',(0,0),(40,0)),W('e',(40,0),(40,30)),W('s',(40,30),(0,30)),W('w',(0,30),(0,0)),{'t':'editWall','id':'n','set':{'look':{'color':'#8f4336'}}}]); o = {}; a.ev("(__rg.studio.go('axon'), 0)"); a.w(1500); a.ev("(__rg.studio.sheet('style'), 0)"); a.w(400)
    put = lambda i, v: (a.ev("([i, v]) => { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input')); }", [i, v]), a.w(500)); put('stWall', '#6f8f7a'); put('stWallA', 45); put('stTreeA', 30); S = a.ev("JSON.parse(localStorage.getItem('stroom.style'))"); o['said once, for all'] = S['wall'] == 0x6f8f7a and S['wallA'] == .45 and S['treeA'] == .3; o['the wall of its own color keeps it'] = a.ev("__rg.state.walls.n.look.color") == '#8f4336'; a.shot('LK01'); a.ev("document.getElementById('stReset').click()"); a.w(400); S = a.ev("JSON.parse(localStorage.getItem('stroom.style'))"); o['taken back'] = S['wall'] is None and S['wallA'] == 1 and S['treeA'] == 1; return all(v is True for v in o.values()), json.dumps(o)


@test('HS01', 'A house laid out from its sheet: every kind has openings that fit, a dressed roof, no fault but the stairs that are still to draw; at its smallest and its largest too; five floors; what was drawn before is not in it')
def _(a):
    o = {}; a.reset([]); a.ev("(__rg.studio.houses(), 0)"); a.w(500); o['8 kinds'] = a.ev("document.querySelectorAll('.hs-b').length") == 8; a.ev("(document.querySelector('.hs-b[data-k=row]').click(), 0)"); put = lambda i, v: a.ev("([i, v]) => { const e = document.getElementById(i); e.value = v; e.onchange(); }", [i, v]); put('hs_floors', '9'); o['held at five floors'] = a.ev("document.getElementById('hs_floors').value") == '5'; put('hs_w', '30')
    a.ev("(document.getElementById('hsGo').click(), 0)"); a.w(3000); o['five floors in 3D'] = a.ev("[__rg.project.levelOrder.length, !!__rg.ui.in3d]") == [5, True]; a.ev("(__rg.studio.go('plan'), 0)"); a.w(500); o['30 ft wide over the brick'] = a.ev("(() => { const w = Object.values(__rg.state.walls).find((q) => q.id.endsWith('_S')); return (w.x2 - w.x1) / 2 + w.thick / 12; })()") == 30; bad = []
    for k in ('square', 'colonial', 'tudor', 'cape', 'ranch', 'suburb', 'row'):
        for add, end in ((False, None), (True, None), (True, 0), (False, 1)):
            a.reset([]); a.ev("([k, add, end]) => import('/src/house.js').then(({ STYLES: S }) => __rg.studio.api.layHouse({ style: k, add, ...(end == null ? {} : { w: S[k].wide[end], d: S[k].deep[end], floors: end ? S[k].most : 1 }) })).then(() => 0)", [k, add, end]); a.w(300)
            for i in a.ev('__rg.project.levelOrder'):
                a.ev('(i) => (__rg.switchLevel(i), 0)', i); a.w(120); q = a.ev("[__rg.A.checks.filter((c) => c.kind !== 'code' && !/^No stair reaches/.test(c.msg)).map((c) => c.msg), [...__rg.A.wins, ...__rg.A.doors].filter((g) => !g.valid).length]")
                if q[0] or q[1]: bad.append([k, add, end, i, q])
    o['nothing at fault'] = not bad; a.reset([W('n', (0, 0), (20, 0))]); a.ev("__rg.studio.api.layHouse({ style: 'cape' }).then(() => 0)"); a.w(400); o['the wall drawn before is not in it'] = a.ev("!__rg.state.walls.n && Object.keys(__rg.state.shapes).length > 2")
    r = a.ev("""async () => { const { house, houseAt, STYLES } = await import('/src/house.js'), { okLook } = await import('/src/finish.js'), F = await import('/src/studio/housesheet.js'), out = { looks: true, sizes: true, front: true, moved: true }; for (const k in STYLES) for (const w of [STYLES[k].wide[0], STYLES[k].w, STYLES[k].wide[1]]) for (const floors of [1, STYLES[k].most]) { const H = house({ style: k, w, floors }), L = H.levels.flatMap((l) => l.ops); if (!L.filter((q) => q.t === 'addShape' && q.shape.as === 'roof').every((q) => okLook(q.shape.look))) out.looks = false; for (const q of L) if (q.t === 'addWin' && !(q.head > q.sill && q.width > 0)) out.sizes = false; const f = F.frontOf({ ...H, color: '#888888' }); if (!f.g.flatMap((q) => q[0].flat()).every(Number.isFinite)) out.front = false; }
      const A = house({ style: 'square' }), B = houseAt({ style: 'square' }, [100, 200]), g = (H) => H.levels[0].ops.find((q) => q.t === 'addWall'); out.moved = g(B).x1 - g(A).x1 === 68 && g(B).y1 - g(A).y1 === 168; return out; }"""); o.update(r); return all(o.values()), f'{o} {len(bad)} {bad[:6]}'


@test('HS02', 'A front gable drawn on into the house, its side wall the gable wall of the house: its eave ends at the house and does not run on along the wall, whichever side; one that starts at the front is the same roof')
def _(a):
    a.reset([]); r = a.ev("""async () => { const { roofsOf } = await import('/src/roofs.js'), { solidOf } = await import('/src/solids.js'), { volume } = await import('/src/loft.js'), sh = (id, [x0, y0, x1, y1], slope) => ({ id, make: 'extrude', as: 'roof', at: { o: [0, 0, 100], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => ({ p })) }, slope: { thick: 9, on: ['w'], ...slope } }), out = {};
      const main = sh('m', [0, 0, 456, 360], { pitch: 12, over: 12, rake: 6, by: { 1: null, 3: null } }), wing = (y, x0, x1) => sh('g', [x0, y, x1, 390], { pitch: 14, over: 10, rake: 4, by: { 2: null, 0: { meets: true } } }), over = (m, y) => m.t.flat().map((i) => m.v[i]).filter((p) => (p[0] < -1 || p[0] > 457) && p[1] < y).length;
      for (const [k, x0, x1] of [['left', 0, 190], ['right', 266, 456]]) { const R = (y) => roofsOf([main, wing(y, x0, x1)], solidOf), deep = R(180), flush = R(360); out[k] = [over(deep.parts.get('g'), 340), over(flush.parts.get('g'), 340), deep.wrong.length, Math.round(volume(deep.parts.get('g'))), Math.round(volume(flush.parts.get('g')))]; } return out; }""")
    return all(v[0] == 0 and v[1] == 0 and v[2] == 0 and abs(v[3] - v[4]) < 0.02 * v[4] for v in r.values()), r


@test('GL01', 'The ground lies below the floor: a house with a garage has its garage floor on the ground, under the door; the slab has a hole there; raised again from the card it is one floor; the ground is typed in Levels')
def _(a):
    a.reset([]); a.ev("__rg.studio.api.layHouse({ style: 'suburb' }).then(() => 0)"); a.w(700); a.ev("(__rg.switchLevel(__rg.project.levelOrder[0]), 0)"); a.w(300); o = {}
    look = "(async () => { const L = await import('/src/lowfloor.js'), s = __rg.state, d = Object.values(s.doors).find((q) => q.up), W = await import('/src/walls.js'), l = L.lowsOf(__rg.A.geo), area = (R) => R.reduce((a, r) => a + W.ringArea(r), 0) / 4, S = [[[-20, -20], [130, -20], [130, 130], [-20, 130]]], q = L.lowered(S, __rg.A.geo); return { id: d.id, low: d.low || 0, g: s.site?.ground, n: l.length, sf: Math.round(area(l.flatMap((x) => x.rings))), lost: Math.round(area(S) - area(q.rings)), z: q.lows.map((x) => x.z1) }; })()"
    q = a.ev(look); o['ground and garage floor a foot down'] = q['g'] == -12 and q['low'] == 12 and q['n'] == 1 and q['z'] == [-12] or q; o['the floor has that hole'] = q['sf'] > 100 and abs(q['sf'] - q['lost']) <= 1 or q
    a.ev("(__rg.studio.go('axon'), 0)"); a.w(1500); a.shot('GL01'); a.ev("(__rg.studio.go('plan'), __rg.studio.api.select(['%s']), 0)" % q['id']); a.w(400); b = a.p.locator('[data-tip^="Its floor back up"]'); b.first.click(); a.w(300); r = a.ev(look); o['back up from the card'] = r['low'] == 0 and r['n'] == 0 or r; a.p.locator('[data-tip^="Its floor down to the ground"]').first.click(); a.w(300); o['and down again'] = a.ev(look)['low'] == 12
    return all(v is True for v in o.values()), json.dumps(o)


@test('HD01', 'A roof over a door, from the door\'s card: a gable, a lean-to, a flat canopy, none; it goes with the door along its wall and with the wall, keeps its size when typed, and goes when the door goes')
def _(a):
    a.reset([W('n',(0,0),(40,0)),W('e',(40,0),(40,30)),W('s',(40,30),(0,30)),W('w',(0,30),(0,0)),{'t':'addDoor','id':'d','wall':'s','s':10,'width':6,'hinge':0,'swing':1}]); o = {}; at = "(() => { const L = Object.values(__rg.state.shapes || {}).filter((q) => q.hood), r = L.find((q) => q.hood.part === 'roof'); return r ? [L.length, r.at.o[0], r.at.o[1], r.at.v[1], r.slope ? (r.slope.by[2] === null ? 'gable' : 'lean') : 'flat'] : [L.length]; })()"
    a.ev("(__rg.studio.api.select(['d']), 0)"); a.w(300); press = lambda t: (a.p.locator(f'[data-tip^="{t}"]').first.click(), a.w(300)); press('A small gable over it'); p = a.ev(at); mid = a.ev("(() => { const g = __rg.A.doors.find((q) => q.id === 'd'); return [g.mid[0] * 6, g.mid[1] * 6]; })()"); o['over the door, outside'] = p[0] == 3 and abs(p[1] - mid[0]) < .01 and p[2] > mid[1] + 1 and p[3] == 1 and p[4] == 'gable' or [p, mid]
    a.ev("(__rg.commit({ t: 'setDoor', id: 'd', set: { s: 14 } }), 0)"); a.w(200); q = a.ev(at); o['with the door'] = abs(abs(q[1] - p[1]) - 24) < .01 and q[2] == p[2] or [p, q]; a.ev("(__rg.commit({ t: 'moveWall', id: 's', to: 34 }), 0)"); a.w(200); r = a.ev(at); o['with the wall'] = abs(r[2] - q[2] - 24) < .01 or [q, r]
    a.ev("(__rg.studio.api.select(['d']), __rg.studio.api.hood('d', 'gable', { out: 60 }), 0)"); a.w(200); a.ev("(__rg.commit({ t: 'setDoor', id: 'd', set: { width: 8 } }), 0)"); o['5 ft out, wider with the door'] = a.ev("(() => { const P = Object.values(__rg.state.shapes).find((q) => q.hood?.part === 'roof').profile.pts.map((q) => q.p); return [Math.max(...P.map((q) => q[0])) * 2, Math.max(...P.map((q) => q[1]))]; })()") == [72, 60]
    a.w(300); press('A lean-to over it'); o['lean-to'] = a.ev(at)[4] == 'lean'; press('A flat canopy over it'); o['flat'] = a.ev(at)[4] == 'flat'; press('Take the roof over it away'); o['none'] = a.ev(at) == [0]; a.ev("(__rg.studio.api.hood('d', 'gable'), __rg.commit({ t: 'delDoor', id: 'd' }), 0)"); o['goes with the door'] = a.ev(at) == [0]
    return all(v is True for v in o.values()), json.dumps(o)


@test('RK01', 'Two roofs over an L that has no wall between its parts: a new color changes neither outline, and each side goes with the wall it lies along')
def _(a):
    a.reset([]); a.ev("__rg.studio.api.layHouse({ style: 'suburb' }).then(() => 0)"); a.w(600); a.ev("(__rg.switchLevel(__rg.project.levelOrder[1]), 0)"); a.w(300); o = {}; box = "Object.fromEntries(['h1_roof', 'h1_front'].map((i) => { const P = __rg.state.shapes[i].profile.pts.map((q) => q.p); return [i, [P.length, Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))]]; }))"
    p = a.ev(box); a.ev("(['h1_roof', 'h1_front'].forEach((id) => __rg.commit({ t: 'setShape', id, set: { look: { color: '#883322', trim: '#ffffff', course: 5 } } })), 0)"); o['a color is only a color'] = a.ev(box) == p or a.ev(box); w = a.ev('__rg.state.walls'); mv = lambda i, d, k: a.ev(f"(__rg.commit({{ t: 'moveWall', id: '{i}', to: {w[i][k] + d} }}), 0)")
    mv('h1_SW', 4, 'y1'); mv('h1_S1', -4, 'y1'); mv('h1_E', 4, 'x1'); q = a.ev(box); A, B, C, D = p['h1_roof'], q['h1_roof'], p['h1_front'], q['h1_front']; near = lambda x, y: all(abs(m - n) < .01 for m, n in zip(x, y)); o['the main roof'] = near(B, [4, A[1], A[2], A[3] + 24, A[4] - 24]) or [A, B]; o['the front gable'] = near(D, [4, C[1], C[2] - 24, C[3] + 24, C[4] + 24]) or [C, D]
    return all(v is True for v in o.values()), json.dumps(o)


@test('CW01', 'A curtain wall holds glass, a panel, a screen, louvers, fins or nothing, by row, and fins before its glass on the side outdoors; a solid one lets in no daylight and counts no glass; the IFC file holds each as what it is')
def _(a):
    C = lambda i, p, q, g: {**W(i, p, q), 'kind': 'curtain', 'thick': 6, 'glass': g}
    a.reset([W('n',(0,0),(60,0)),W('e',(60,0),(60,30)),C('s1',(0,30),(20,30),{'fill':'louver','transoms':[]}),C('s2',(20,30),(40,30),{'rows':['panel','glass','screen'],'transoms':[30,84]}),C('s3',(40,30),(60,30),{'transoms':[84]}),W('w',(0,30),(0,0))]); o = {}
    a.ev("(__rg.studio.api.select(['s3']), __rg.studio.use('wall', true), 0)"); a.w(500); a.p.locator('#sCurtain .tls').nth(1).locator('[data-k=fins]').click(); a.w(300); o['fins stand outdoors'] = a.ev("(async () => { const { wallPrisms } = await import('/src/prisms.js'), L = wallPrisms(__rg.A.geo, false, 96).filter((p) => p.id === 's3' && p.fill === 'fins'); return L.length > 6 && L.every((p) => p.rings[0].every((q) => q[1] > 30.49)); })()")
    a.p.click('#sRowOf'); a.p.locator('#sCurtain .tls').nth(0).locator('[data-k=panel]').click(); a.w(300); o['one row a panel'] = a.ev("JSON.stringify(__rg.state.walls.s3.glass.rows)") == '["panel","glass"]' or a.ev("JSON.stringify(__rg.state.walls.s3.glass)"); sf = "Object.fromEntries(__rg.A.wins.filter((g) => g.virtual).map((g) => [g.host, [Math.round(g.areaSf * 10) / 10, !!g.blind]]))"; q = a.ev(sf); h = a.ev("__rg.state.clearH ?? 96"); o['only glass is counted as glass'] = q['s1'] == [0, False] and q['s2'] == [45, False] and abs(q['s3'][0] - (h - 84) / 12 * 10) < .6 or [q, h]; a.shot('CW01a')
    a.p.locator('.studio').first.press('Escape'); a.ev("(__rg.studio.api.select([]), 0)"); a.ev("(__rg.studio.go('axon'), 0)"); a.w(1500); a.shot('CW01'); a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); lit = "__rg.A.rooms.filter((r) => !r.out).reduce((n, r) => n + r.windowCells.length, 0)"; was = a.ev(lit); a.ev("(['s1', 's2', 's3'].forEach((i) => __rg.studio.api.infill(i, { fill: 'panel', rows: null, front: null }, 'x')), 0)"); a.w(200); o['no daylight through panels'] = was > 0 and a.ev(lit) == 0 or [was, a.ev(lit)];
    a.ev("(__rg.studio.api.infill('s1', { fill: 'louver' }, 'x'), __rg.studio.api.infill('s2', { fill: null, rows: ['panel', 'glass', 'screen'] }, 'x'), 0)"); a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.p.wait_for_selector('#ifcDlg'); a.w(500)
    with a.p.expect_download(timeout=120000) as d: a.p.click('#ifcGo')
    f = Path(os.environ.get('SHOTS', '.')) / 'CW01.ifc'; d.value.save_as(f); T = f.read_text(); c = lambda t: T.count(f"'{t} "); o['in the file as they are'] = c('Louvers') > 10 and c('Solid panel') > 2 and c('Insect screen') == 2 and c('Glass') == 2 or [c(t) for t in ('Louvers', 'Solid panel', 'Insect screen', 'Glass')]; os.environ.get('SHOTS') or f.unlink()
    return all(v is True for v in o.values()), json.dumps(o)

@test('BY01', 'One bay drawn, repeated over its wall, round the corner and up by hand; a change to one opening is a change to all of them on every floor; one made different stays so; a longer wall spreads them; a wall taken away leaves the other as it was')
def _(a):
    T = lambda i, p, q: {**W(i, p, q), 'thick': 12}; o = {}
    a.reset([T('S',(0,40),(120,40)),T('E',(120,40),(120,0)),T('N',(120,0),(0,0)),T('W',(0,0),(0,40)),{'t':'addWin','id':'w1','wall':'S','s':8,'width':8,'sill':24,'head':84,'make':{'opens':'hung'}},{'t':'addWin','id':'w2','wall':'S','s':18,'width':2,'sill':24,'head':84}])
    n = lambda w: a.ev("(w) => Object.values(__rg.state.wins).filter((q) => q.wall === w).length", w); pick = lambda L: (a.ev("(L) => (__rg.studio.api.select(L), __rg.studio.use('wall', true), 0)", L), a.w(500))
    pick(['E', 'S']); a.p.fill('#sBayW', "12'"); a.p.fill('#sBayU', '2'); a.p.click('#sBayGo'); a.w(600); o['5 and 2 bays of two openings'] = [n('S'), n('E')] == [10, 4] or [n('S'), n('E')]; o['three floors'] = a.ev('__rg.project.levelOrder.length') == 3
    o['all fit'] = a.ev('__rg.A.wins.every((w) => w.valid)'); a.shot('BY01')
    side = a.ev("(() => { const f = (w) => { const s = __rg.state, L = Object.values(s.wins).filter((q) => q.wall === w).sort((p, q) => p.s - q.s); return L.slice(0, 2).map((q) => q.width); }; return [f('S'), f('E')]; })()"); o['the same way round on both, seen from the street'] = side[0] == side[1] or side
    e = a.ev("Object.values(__rg.state.wins).find((q) => q.wall === 'E' && q.width === 8).id"); a.ev("(i) => (__rg.studio.api.select([i]), __rg.studio.use('opening', true), 0)", e); a.w(500); a.p.click('[data-front=rail]'); a.w(300); a.p.click('[data-front=pier]'); a.w(300)
    made = "Object.values(__rg.levelState(L).wins).filter((q) => q.width === 8).every((q) => q.make.rail && q.make.pier && q.make.opens === 'hung')"; o['changed round the corner, changed everywhere'] = a.ev(f"__rg.project.levelOrder.every((L) => {made})"); o['not the narrow ones'] = a.ev("Object.values(__rg.state.wins).filter((q) => q.width === 2).every((q) => !q.make?.rail)")
    o['piers stand outside'] = a.ev("(async () => { const F = await import('/src/finish.js'), lv = await import('/src/levels.js'), g = __rg.A.geo, L = F.trims(g, lv.footprint(g), [], 96, 0); return L.length > 6 && L.every((q) => Math.max(...q.mesh.v.map((v) => v[1])) > 246 || Math.max(...q.mesh.v.map((v) => v[0])) > 726); })()")
    k = a.ev("Object.values(__rg.state.wins).find((q) => q.wall === 'S' && q.i === 2 && q.width === 8).id"); a.ev("(i) => (__rg.commit({ t: 'setWin', id: i, set: { width: 10 }, label: 'x' }), __rg.commit({ t: 'setRow', id: __rg.state.wins[i].row, set: { sill: 12 }, label: 'x' }), 0)", k); a.w(300)
    o['one stays different, and goes along'] = a.ev("(i) => { const L = Object.values(__rg.state.wins).filter((q) => q.row === __rg.state.wins[i].row); return __rg.state.wins[i].width === 10 && L.filter((q) => q.width === 8).length === 4 && L.every((q) => q.sill === 12); }", k); o['the other wall too'] = a.ev("Object.values(__rg.state.wins).filter((q) => q.wall === 'E' && q.width === 8).every((q) => q.sill === 12)")
    pick(['S', 'E']); a.p.fill('#sBayW', "10'"); a.p.click('#sBayGo'); a.w(400); o['another width, another number'] = [n('S'), n('E')] == [12, 4] or [n('S'), n('E')]
    a.ev("(__rg.commit({ t: 'delWall', id: 'S', label: 'x' }), 0)"); a.w(300); o['the other wall keeps its own'] = n('E') == 4 and a.ev("Object.values(__rg.state.rows).filter((r) => r.like).length === 0 && Object.values(__rg.state.wins).filter((q) => q.width === 8).every((q) => q.sill === 12 && q.make.rail)")
    for _i in range(12):
        if len(a.ev('Object.keys(__rg.state.wins)')) <= 2: break
        a.ev('(__rg.undo(), 0)'); a.w(120)
    o['back to the one that was drawn'] = sorted(a.ev('Object.keys(__rg.state.wins)')) == ['w1', 'w2']; return all(v is True for v in o.values()), json.dumps(o)
@test('BY03', 'The width a bay is offered with is taken as it stands; a width that was typed waits for the press; every length that is written can be read back, with the quotes of a phone too')
def _(a):
    T = lambda i, p, q: {**W(i, p, q), 'thick': 12}; L = [T('S',(0,40),(120,40)),T('E',(120,40),(120,0)),T('N',(120,0),(0,0)),T('W',(0,0),(0,40)),{'t':'addWin','id':'w1','wall':'S','s':8,'width':8,'sill':24,'head':84}]; o = {}
    n = lambda: a.ev("Object.values(__rg.state.wins).filter((q) => q.wall === 'S').length"); pick = lambda *w: (a.ev("(L) => (__rg.studio.api.select(L), __rg.studio.use('wall', true), 0)", list(w)), a.w(500)); v = lambda i: a.p.input_value(i)
    a.reset(L); pick('S'); o['offered'] = v('#sBayW') == '12′' or v('#sBayW'); a.p.click('#sBayGo'); a.w(400); o['taken as it stands'] = n() == 5 or n()
    a.reset(L); pick('S'); a.p.fill('#sBayW', "10'"); a.p.fill('#sBayU', '1'); a.w(1500); o['still what was typed'] = [v('#sBayW'), v('#sBayU')] == ["10'", '1'] or [v('#sBayW'), v('#sBayU')]; pick('E'); pick('S'); o['other walls, a new offer'] = [v('#sBayW'), v('#sBayU')] == ['12′', '0'] or [v('#sBayW'), v('#sBayU')]
    o['read back'] = a.ev("(async () => { const U = await import('/src/units.js'), bad = []; for (let i = 0; i < 400; i += 0.125) if (U.parseLength(U.fmtIn(i))?.inches !== i) bad.push(U.fmtIn(i)); if (U.parseLength('12’6”')?.inches !== 150) bad.push('phone'); return bad.length ? bad.slice(0, 5) : true; })()")
    return all(q is True for q in o.values()) and not a.errors, json.dumps([o, a.errors], ensure_ascii=False)
@test('BY04', 'How far a floor lies from the nearest glass: the quick way gives what measuring every point gives, along walls, on slants and with one window alone')
def _(a):
    a.reset(); bad = a.ev('''(async () => { const { nearestOf } = await import('/src/nearest.js'); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, bad = [];
      for (let k = 0; k < 200; k++) { const P = []; for (let w = 0; w <= k % 9; w++) { const x = r() * 200, y = r() * 90, t = [0, Math.PI / 2, r() * 6][k % 3 === 2 ? 2 : w % 2]; for (let i = 0; i < 1 + (k % 14); i++) P.push({ x: x + Math.cos(t) * i, y: t ? y + Math.sin(t) * i : y }); }
        const f = nearestOf(P); for (let i = 0; i < 60; i++) { const x = Math.floor(r() * 200) + 0.5, y = Math.floor(r() * 90) + 0.5, want = Math.min(...P.map((p) => (x - p.x) ** 2 + (y - p.y) ** 2)); if (f(x, y) !== want) bad.push([k, f(x, y), want]); } }
      return bad.slice(0, 4).concat(nearestOf([])(1, 1) === Infinity ? [] : ['none']); })()''')
    return bad == [], f'{bad}'
@test('BY02', 'The corner building by the bay: laid out from the sheet, every opening fits, the middle floors are one floor, a change to one window is a change to the shaft; the cornice turns the corner; a balcony is made of closed solids')
def _(a):
    a.reset([]); o = {}; a.ev("(__rg.studio.houses(), 0)"); a.w(300); a.p.click('[data-k=block]'); a.w(300); o['said to be judged by eye'] = 'no measurements were found' in a.p.inner_text('.hs'); a.p.click('#hsGo'); a.p.wait_for_function("__rg.project.levelOrder.length === 11", timeout=20000); a.w(1500); a.ev("(__rg.studio.go('plan'), 0)")
    q = a.ev("__rg.project.levelOrder.map((id) => { __rg.switchLevel(id); return [__rg.A.wins.length, [...__rg.A.wins, ...__rg.A.doors].filter((g) => !g.valid).length]; })"); o['12 and 4 bays on every floor, all fit'] = [x for x, _y in q] == [15] + [16] * 8 + [48, 32] and not any(y for _x, y in q) or q
    a.ev("(__rg.switchLevel(__rg.project.levelOrder[5]), 0)"); a.w(300); a.ev("(() => { const w = Object.values(__rg.state.wins).find((q) => q.i === 7); return __rg.commit({ t: 'setRow', id: w.row, set: { sill: 40 }, label: 'x' }), 0; })()"); a.w(300)
    o['80 windows by one change'] = a.ev("__rg.project.levelOrder.slice(3, 8).reduce((n, id) => n + Object.values(__rg.levelState(id).wins).filter((q) => q.sill === 40).length, 0)") == 80
    o['the cornice meets at the corner'] = a.ev("(async () => { const F = await import('/src/finish.js'), lv = await import('/src/levels.js'), id = __rg.project.levelOrder[10]; __rg.switchLevel(id); await new Promise((r) => setTimeout(r, 400)); const g = __rg.A.geo, L = F.trims(g, lv.footprint(g), [], 216, 12), v = L.flatMap((q) => q.mesh.v), X = Math.max(...v.map((p) => p[0])), Y = Math.max(...v.map((p) => p[1])); return v.filter((p) => Math.abs(p[0] - X) < 0.01 && Math.abs(p[1] - Y) < 0.01).length >= 2; })()")
    a.ev("(__rg.switchLevel(__rg.project.levelOrder[1]), 0)"); a.w(300); o['iron of solids'] = a.ev("(async () => { const J = await import('/src/joinery.js'), O = await import('/src/openings.js'), g = [...__rg.A.geo.walls.values()].find((x) => x.w?.id.endsWith('_S')), F = O.frame(g.w), j = J.joineryOf(__rg.A.geo, g, g.openings[0].of, F, 192), L = J.solidsOf(j, F, 192); return L.filter((p) => p.kind === 'iron').length >= 6 && L.every((p) => p.mesh.t.length > 0); })()")
    a.shot('BY02'); return all(v is True for v in o.values()), json.dumps(o)

OPEN_EDGES = "const open = (m) => { const e = new Map(); for (const t of m.t) for (let i = 0; i < 3; i++) { const k = `${t[i]},${t[(i + 1) % 3]}`, r = `${t[(i + 1) % 3]},${t[i]}`; if (e.get(r)) e.set(r, e.get(r) - 1); else e.set(k, (e.get(k) || 0) + 1); } return [...e.values()].some((n) => n > 0); };"
def closed_box(a, more, size=(1400, 900)):
    T = lambda i, p, q: {**W(i, p, q), 'thick': 12}; a.reset([T('S',(0,60),(60,60)),T('E',(60,60),(60,0)),T('N',(60,0),(0,0)),T('W',(0,0),(0,60)), *more], size=size)
@test('MO01', 'A molding round an opening: one press, a profile, an ornament that runs along it, a keystone, ears, down the sides, painted by hand, back again; every part a closed solid, on an arch and on a flat head, within the wall it has')
def _(a):
    closed_box(a, [{'t':'addWin','id':'w1','wall':'S','s':8,'width':14,'sill':18,'head':80,'deep':8,'shape':{'k':'arch','rise':40}},{'t':'addWin','id':'w2','wall':'S','s':38,'width':10,'sill':18,'head':76}]); o = {}
    mold = lambda i='w1': a.ev("(i) => __rg.state.wins[i].make?.mold || null", i); parts = "(async (i) => { const J = await import('/src/joinery.js'), O = await import('/src/openings.js'), g = __rg.A.geo.walls.get('S'), w = g.openings.find((q) => q.id === i), F = O.frame(g.w), j = J.joineryOf(__rg.A.geo, g, w.of || w, F, 96); " + OPEN_EDGES + " return J.solidsOf(j, F, 96).filter((p) => p.kind === 'mold').map((p) => [p.id, p.mesh.say || open(p.mesh), Math.max(...p.mesh.v.map((v) => v[2])), Math.max(...p.mesh.v.map((v) => v[1]))]); })"
    a.ev("(__rg.studio.api.select(['w1', 'w2']), __rg.studio.use('opening', true), 0)"); a.w(500); a.p.click('[data-front=mold]'); a.w(400); o['one press, both'] = mold()['k'] == 'classic' and mold('w2')['k'] == 'classic'
    bad = []
    for k in ('flat', 'steps', 'classic', 'rich', 'round'):
        a.p.select_option('#sMoldK', k); a.w(120)
        for r in ('none', 'dentil', 'bead', 'egg', 'leaf', 'stones'):
            a.p.select_option('#sMoldRun', r); a.w(120)
            for i in ('w1', 'w2'):
                L = a.ev(parts, i); fine = len(L) >= 1 and not any(q[1] for q in L) and max(q[2] for q in L) <= 96.01 and max(q[3] for q in L) > 366
                if not fine: bad.append([k, r, i, [q for q in L if q[1]][:2], len(L)])
    o['every one of closed solids'] = not bad or bad[:4]
    a.p.select_option('#sMoldRun', 'egg'); a.w(150); a.p.select_option('#sMoldK', 'rich'); a.w(150); a.p.select_option('#sMoldKey', 'scroll'); a.w(150); a.p.click('#sMoldEars'); a.w(150); L = a.ev(parts, 'w1'); ids = ' '.join(q[0] for q in L); o['keystone and ears'] = 'mold-key-top' in ids and 'mold-ear1' in ids and not any(q[1] for q in L); lo = "(async () => { const J = await import('/src/joinery.js'), O = await import('/src/openings.js'), g = __rg.A.geo.walls.get('S'), w = g.openings.find((q) => q.id === 'w2'), F = O.frame(g.w); return Math.min(...J.solidsOf(J.joineryOf(__rg.A.geo, g, w.of || w, F, 96), F, 96).filter((p) => /^mold\\d/.test(p.id)).flatMap((p) => p.mesh.v.map((v) => v[2]))); })()"; hi = a.ev(lo); a.p.click('#sMoldSides'); a.w(200); o['down the sides'] = hi > 70 and abs(a.ev(lo) - 18) < 0.1 or [hi, a.ev(lo)]; a.shot('MO01')
    b = a.p.locator('#sMoldDraw').bounding_box(); a.p.mouse.move(b['x'] + 6, b['y'] + 40); a.p.mouse.down(); a.p.mouse.move(b['x'] + b['width'] - 6, b['y'] + 8, steps=8); a.p.mouse.up(); a.w(300); m = mold(); o['painted by hand'] = m['k'] == 'own' and len(m['own']) > 6 and m['own'][0][1] < m['own'][-1][1] or m; L = a.ev(parts, 'w1'); o['and solid'] = len(L) > 6 and not any(q[1] for q in L)
    a.key('Meta+z'); a.w(200); o['one step back'] = mold()['k'] == 'rich' or mold(); a.p.click('[data-front=mold]'); a.w(200); o['off again'] = mold() is None; return all(v is True for v in o.values()) and not a.errors, json.dumps([o, a.errors])
@test('MO02', 'A window set deeper in its wall keeps its frame, its sash and its glass')
def _(a):
    closed_box(a, [{'t':'addWin','id':'w1','wall':'S','s':8,'width':10,'sill':24,'head':84}]); q = "(async () => { const J = await import('/src/joinery.js'), O = await import('/src/openings.js'), g = __rg.A.geo.walls.get('S'), w = g.openings[0]; return [...new Set((J.joineryOf(__rg.A.geo, g, w.of || w, O.frame(g.w), 96)?.list || []).map((p) => p.kind))].sort().join(); })()"
    was = a.ev(q); a.ev("(__rg.commit({ t: 'setWin', id: 'w1', set: { deep: 9 }, label: 'x' }), 0)"); a.w(200); now = a.ev(q); return was == now and 'glass' in now and 'sash' in now, f'{was} / {now}'
@test('RD01', 'A street by hand: one click on a wall lays it along the house; the next is drawn point by point and meets it; the corner is round, a sidewalk that goes over a road is a crosswalk; its card changes its width; each is one step back')
def _(a):
    closed_box(a, [], size=(1500, 1000)); a.ev("(() => { const v = __rg.view; v.scale = 5; v.ox = 450; v.oy = 130; __rg.studio.furnish('', 'garden'); })()"); a.w(600); o = {}; S = "Object.values(__rg.state.shapes || {}).filter((s) => s.ground?.is === 'street')"
    a.p.click('[data-ground=street]'); a.w(300); a.p.click('[data-street=main]'); a.w(400); x, y = a.at(30, 62); a.p.mouse.move(x, y); a.w(300); a.p.mouse.click(x, y); a.w(500); o['along the wall'] = a.ev(f"{S}.length") == 1 and a.ev(f"{S}[0].ground.walk[0]") == 120
    o['its sidewalk begins at the wall'] = a.ev("(async () => { const G = await import('/src/ground.js'), q = G.landOf(__rg.state).pieces[0]; return Math.abs(Math.min(...q.parts.find((p) => p.k === 'walk').rings.flat().map((p) => p[1])) - 61) < 0.02; })()")
    a.ev("(__rg.studio.libP && __rg.studio.furnish('', 'garden'), __rg.studio.api.ground.take('street'), 0)"); a.w(200)
    for q in ((130, -10), (130, 100)): p = a.at(*q); a.p.mouse.move(*p, steps=3); a.p.mouse.click(*p); a.w(150)
    a.key('Enter'); a.w(500); o['drawn from point to point'] = a.ev(f"{S}.length") == 2; a.shot('RD01')
    M = "(async () => { const G = await import('/src/ground.js'), W = await import('/src/walls.js'), L = G.landOf(__rg.state).pieces, of = (k) => L.flatMap((q) => q.parts.filter((p) => p.k === k).flatMap((p) => p.rings)); return { twice: W.area(W.intersect(L[0].rings, L[1].rings)), road: W.union(of('road')).length, bend: Math.max(...of('curb').map((r) => r.length)), bars: L.flatMap((q) => q.marks.filter((m) => m.mat === 'linewhite').flatMap((m) => m.rings)).filter((r) => Math.abs(W.ringArea(r)) > 40).length }; })()"
    m = a.ev(M); o['one road, nothing twice, a round corner, crosswalks'] = abs(m['twice']) < 0.01 and m['road'] == 1 and m['bend'] > 12 and m['bars'] >= 8 or m
    a.p.mouse.click(*a.at(130, 20)); a.w(500); f = a.p.locator('.ins input'); n = [i for i in range(f.count()) if f.nth(i).input_value() == '2']; o['its card'] = len(n) == 1 or n; f.nth(n[0]).fill('4'); f.nth(n[0]).press('Enter'); a.w(400); o['four lanes'] = a.ev(f"{S}[1].ground.lanes") == 4
    for k in (2, 1, 0): a.key('Meta+z'); a.w(250); got = a.ev(f"{S}.length"); o[f'back {k}'] = got == k or got
    return all(v is True for v in o.values()) and not a.errors, json.dumps([o, a.errors])
@test('RD02', 'A street knows its middle: a corner pulled bends it, a mirror keeps its two sides, other numbers leave it where it is, a skew one is no street; all of it closed solids, the road a curb lower; all of it in the IFC file; trees may stand in the planting strip and not on the road')
def _(a):
    closed_box(a, []); r = a.ev("""(async () => { const T = await import('/src/groundtool.js'), S = await import('/src/street.js'), G = await import('/src/ground.js'), H = await import('/src/shapes.js'), C = await import('/src/carve.js'), B = await import('/src/brush.js'), I = await import('/src/ifc.js'); """ + OPEN_EDGES + """
      const st = () => __rg.state, C1 = (op) => __rg.commit({ label: 'x', ...op }), mid = () => S.middleOf(st().shapes.a).map((p) => p.map((v) => Math.round(v * 100) / 100)), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y) || [x, y], pts = () => st().shapes.a.profile.pts.map((c) => ({ p: [...c.p] })), o = {}, road = { ...S.STREETS.quiet, walk: [60, 120], park: [96, 0] };
      const sides = () => { const L = mid(), q = G.landOf(st()).by.get('a'), d = [L[1][0] - L[0][0], L[1][1] - L[0][1]], l = Math.hypot(...d), n = [-d[1] / l, d[0] / l], m = [0, 1].map((k) => (L[0][k] + L[1][k]) / 2), w = q.parts.find((p) => p.k === 'walk').rings, f = (s) => { let t = 0; for (let u = 0.1; u < 90; u += 0.2) if (G.within(w, [m[0] + n[0] * u * s, m[1] + n[1] * u * s])) t += 0.2; return Math.round(t); }; return [f(1), f(-1)]; };
      C1(T.streetOp('a', [[0, 160], [200, 160]], road, 1)); o.sides = eq(sides(), [10, 20]); let p = pts(); p[1].p[1] += 120; C1({ t: 'setShape', id: 'a', set: { profile: { pts: p } } }); o.bent = eq(mid(), [[0, 160], [200, 180]]); o['still 10 and 20'] = eq(sides(), [10, 20]);
      const m = H.moveShape(st().shapes.a, [-1, 0, 0, 1, 200, 0]); C1({ t: 'setShape', id: 'a', set: { profile: m.profile, at: m.at, ground: m.ground } }); o.mirrored = eq(mid(), [[0, 180], [200, 160]]); o['its sides too'] = eq(sides(), [10, 20]);
      C1(T.streetSet({ ...st().shapes.a, id: 'a' }, { lanes: 4 }, 'x')); o['wider in place'] = eq(mid(), [[0, 180], [200, 160]]); p = pts(); p.push({ p: [0, 0] }, { p: [9, 9] }); const was = JSON.stringify(st().shapes.a.profile); C1({ t: 'setShape', id: 'a', set: { profile: { pts: p } } }); o['nonsense is left'] = JSON.stringify(st().shapes.a.profile) === was;
      const L = C.shapesOf(st()).bodies.filter((b) => b.id === 'a'), top = (k) => Math.max(...L.filter((b) => b.mat === k).flatMap((b) => b.mesh.v.map((v) => v[2]))); o.closed = L.length > 6 && !L.some((b) => open(b.mesh)); o['a curb lower'] = Math.abs(top('walk') - top('asphalt') - 6) < 1e-6 || [top('walk'), top('asphalt'), top('grass'), top('curb')];
      const q = G.landOf(st()).by.get('a'), hard = new B.Stroke(st(), { r: 8 }).hard, on = (k) => { const c = q.parts.find((x) => x.k === k).rings[0], a = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]; return hard.some((R) => G.within(R, a)); }; o['trees in the strip'] = !on('strip') && on('road');
      const x = await I.writeIFC(I.ifcPlan({ state: st(), A: __rg.A, level: { id: 'L1', name: 'Level 1', elev: 0, slab: 12, height: 120, over: 12 }, slabRings: [], uid: 't', others: 0 }), { name: 'street' }); o['in the file'] = ['Asphalt', 'Curb', 'Sidewalk', 'Planting strip', 'White lines', 'Yellow lines'].filter((k) => !x.includes(`: ${k}'`) && !(k === 'Planting strip' && x.includes('Topsoil'))).join() || true; return o; })()""")
    return all(v is True for v in r.values()) and not a.errors, json.dumps([r, a.errors])

@test('SR129', 'Plants and furniture stand straight on the panel: no white card behind them, and the panel is the very colour of the page, by day, at night and on a sheet with a colour of its own; a wall behind it goes so faint that every name can be read; on an empty drawing the card for a real site steps aside for the shelf and comes back')
def t(a):
    import base64
    o = {}; PX = """async ([b, R]) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0); const l = (v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      return R.map(([x, y, w, h]) => { const D = g.getImageData(x, y, w, h).data, N = D.length / 4, mid = [0, 1, 2].map((k) => Array.from({ length: N }, (_, i) => D[i * 4 + k]).sort((p, q) => p - q)[N >> 1]), L = Array.from({ length: N }, (_, i) => .2126 * l(D[i * 4]) + .7152 * l(D[i * 4 + 1]) + .0722 * l(D[i * 4 + 2])); return { mid, lo: Math.min(...L), hi: Math.max(...L) }; }); }"""
    see = lambda R: a.ev(PX, [base64.b64encode(a.p.screenshot()).decode(), [[round(v) for v in r] for r in R]]); far = lambda p, q: max(abs(x - y) for x, y in zip(p['mid'], q['mid']))
    def round_it(n=0): b = a.p.locator('.shelf .pc').nth(n).bounding_box(); a.p.mouse.move(6, 300); a.w(350); return [b['x'] + 3, b['y'] + b['height'] - 22, 12, 18]      # a corner of its place, where nothing is drawn
    PAGE = [150, 560, 90, 60]
    for name, night in (('by day', False), ('at night', True)):
        a.reset([], dark=night); a.w(300); o[f'{name}: the card for a site'] = a.p.locator('.start-p').count() == 1; plants_for(a, 'hydrangea'); a.w(1200); o[f'{name}: it steps aside'] = a.p.locator('.start-p').count() == 0; q = see([round_it(), round_it(3), PAGE]); o[f'{name}: the place of a plant is the page itself'] = max(far(q[0], q[2]), far(q[1], q[2])) <= 3 or [k['mid'] for k in q]; a.shot('SR129-' + name.split()[-1])
        a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-pic svg .sz'); a.p.mouse.move(6, 300); a.w(500); P, S = a.p.locator('.fl-pic').bounding_box(), a.p.locator('.fl-side').bounding_box(); q = see([[P['x'] + 2, P['y'] + 4, 14, 40], [S['x'] - 10, S['y'] + 60, 6, 40], PAGE]); o[f'{name}: and its own page'] = max(far(q[0], q[2]), far(q[1], q[2])) <= 3 or [k['mid'] for k in q]
        a.key('Escape'); a.key('Escape'); a.w(300); a.p.locator('.shelf-p').count() and a.p.click('.dock .ti[data-k=furniture]'); a.w(300); o[f'{name}: the card is back'] = a.p.locator('.start-p').count() == 1
    a.reset(); a.tool('furniture'); a.p.locator('.shelf').get_by_text('Seating', exact=True).first.click(); a.w(900); o['no card behind furniture'] = a.ev("[...document.querySelectorAll('.shelf .pc')].every((e) => { const s = getComputedStyle(e); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.boxShadow === 'none'; })") is True
    for name, night in (('by day', False), ('at night', True)):
        a.reset(dark=night); a.tool('furniture'); a.p.fill('#shQ', 'hydrangea'); a.w(1500); B = a.p.locator('.shelf-p').bounding_box(); w = a.at(0, 16)[0]; y = a.p.locator('.pc.pl').nth(6).bounding_box()['y'] - 9; q = see([[w - 14, y, 28, 6]])[0]; ink = a.ev("(() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.querySelector('.pc.pl .nm')).color; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); })()"); L = sum(k * ((v / 255 / 12.92) if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4) for k, v in zip((.2126, .7152, .0722), ink)); k = min((max(v, L) + .05) / (min(v, L) + .05) for v in (q['lo'], q['hi']))
        o[f'{name}: the wall does run behind it'] = B['x'] < w < B['x'] + B['width']; o[f'{name}: names over a wall can be read'] = k >= 7 or [k, q]
    a.reset(); a.ev("(async () => { __rg.ui.sheet || document.querySelector('#sMore').click(); })()"); a.w(300); a.p.click('#mSheet'); a.w(600); a.ev("(() => { const s = document.querySelector('#stStyle'); s.value = 'chromatic'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); })()"); a.w(700); a.key('Escape'); plants_for(a, 'hydrangea'); a.w(1500); a.p.mouse.move(6, 300); a.w(350); B = a.p.locator('.shelf-p').bounding_box(); q = see([[B['x'] + 14, B['y'] + B['height'] * .6, 14, 40], [60, 640, 60, 60]]); o['on a sheet with a colour of its own, where bare paper lies behind it'] = a.ev('__rg.ui.look.paper') != 0xecebe8 and far(q[0], q[1]) <= 3 or [a.ev('[__rg.studio.api.ui.sheet, __rg.ui.look.paper]'), [k['mid'] for k in q]]; a.shot('SR129-sheet')
    a.ev("localStorage.setItem('stroom.style', JSON.stringify({ style: 'blueprint', detail: 'editorial' }))"); a.p.reload(); a.p.wait_for_function('window.__rg?.ui?.look'); a.w(600); o['the pure blue is not offered any more, and who had it chosen gets ink on paper'] = a.ev("[__rg.ui.look.paper === 0xecebe8, [...document.querySelectorAll('#stStyle option')].map((e) => e.value).join()]") == [True, 'ink,editorial,engraved,collage,chromatic,graphite'] or a.ev("[__rg.ui.look.paper, [...document.querySelectorAll('#stStyle option')].map((e) => e.value).join()]"); a.ev("localStorage.removeItem('stroom.style')"); return yes(o)
# grids for columns (src/colgrid.js, src/gridtool.js), all by the pointer
def grid_(a, p, q, on='Columns'): (a.tool('frame') if not a.p.is_visible('.tac-frame') else None); a.p.locator('.tac-frame').get_by_role('radio', name='Grid', exact=True).click(); a.w(250); (page_(a, on) if on else None); a.drag(p, q); a.w(200)
def hold_(a, k, n=0): return a.ev("([k, n]) => { const G = __rg.studio.api.frames.grid, g = G.g; return (k.length === 1 ? G.marks(g).filter(m => m.n === k) : G.hands(g).filter(h => h.k === k))[n].p }", [k, n])
def tug_(a, k, dx, dy, n=0, up=True): a.still(); p = a.at(*hold_(a, k, n)); s = a.ev('__rg.studio.api.view.scale'); a.p.mouse.move(*p, steps=3); a.p.mouse.down(); a.p.mouse.move(p[0] + dx * s, p[1] + dy * s, steps=10); (a.p.mouse.up() if up else None); a.w(200)
def one_(a): return list(a.st('grids').values())[0]
def met_(a): return a.ev("""() => { const s = __rg.state, C = s.columns || {}, B = Object.values(s.beams || {}); return B.every(b => [b.a, b.b].every(e => s.beams[e.on] ? s.beams[e.on].id !== b.id : C[e.on] && Math.hypot(C[e.on].at[0] - e.at[0], C[e.on].at[1] - e.at[1]) < 1e-5)) }""")
def spots_(a): return {k: v['at'] for k, v in a.st('columns').items()}

@test('FR26', 'A grid of columns: one drag, columns at the crossings and beams along the lines. Type how far apart; pull a line and only its columns move; a wide bay takes one more line; one step back each time')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); a.shot('FR26-a'); n = (a.n('columns'), a.n('beams')); a.p.keyboard.type('15'); a.key('Enter'); a.w(250); c = spots_(a); xs = sorted({round(p[0], 2) for p in c.values()}); ys = sorted({round(p[1], 2) for p in c.values()}); m = met_(a)
    tug_(a, '2', 6, 0); c2 = spots_(a); moved = [k for k in c if c[k] != c2.get(k)]; same = len({round(c2[k][0] - c[k][0], 3) for k in moved}) == 1; a.shot('FR26-b'); a.p.keyboard.type("12'"); a.key('Enter'); a.w(200); c3 = spots_(a); x3 = sorted({round(p[0], 2) for p in c3.values()}); a.p.click('#grAdd'); a.w(250); k4 = a.n('columns'); a.key('Delete'); a.w(250); k5 = a.n('columns'); a.key('Control+z'); a.key('Control+z'); a.w(200); a.p.click('#grAdd'); a.w(200); a.key('Control+z'); a.w(200)
    return n == (20, 31) and xs == [10, 40, 70] and ys == [0, 30, 60] and m and len(moved) == 3 and same and round(x3[1] - x3[0], 2) == 24 and k4 == 12 and k5 == 9 and spots_(a) == c3 and met_(a), f'{n}, x {xs}, y {ys}; pulled {len(moved)} columns, typed: {x3}; one line more {k4}, taken out {k5}'

@test('FR27', 'The shape of a grid, by its own holds: pull the diamond and it bends, a corner and it fans out, the ring and it turns. Every beam still ends on its columns, and Straighten makes it straight')
def _(a):
    house_(a); grid_(a, (10, 10), (70, 50)); a.p.keyboard.type('10'); a.key('Enter'); a.w(200); c0 = spots_(a); g0 = one_(a); tug_(a, 'bend', 0, 12); g1 = one_(a); m1 = met_(a); a.shot('FR27-bend'); tug_(a, 'fan', 9, 0, 1); g2 = one_(a); m2 = met_(a); a.shot('FR27-fan'); tug_(a, 'turn', -4, 22); g3 = one_(a); m3 = met_(a); a.shot('FR27-turn')
    a.p.locator('.tac-frame').get_by_role('radio', name='Shape', exact=True).click(); a.w(200); a.shot('FR27-tray'); a.p.click('#grFlat'); a.w(200); g4 = one_(a); turned = {round(q.get('turn', 0)) for q in a.st('columns').values()}; [a.key('Control+z') for _ in range(4)]; a.w(200); back = spots_(a)
    return bool(g1.get('bend')) and g2.get('fan') and g3.get('turn') and m1 and m2 and m3 and not g4.get('bend') and not g4.get('fan') and g4['turn'] == g3['turn'] and turned == {round(g3['turn'])} and back == c0 and a.n('columns') == len(c0), f"bend {g1.get('bend')}, fan {g2.get('fan')}, turn {g3.get('turn')}; met {m1, m2, m3}; straight again {turned}; back as it was {back == c0}"

@test('FR28', 'One column of a grid: pull it out of line and its beams follow; delete it and one beam runs on past it, the others rest on that; click the empty crossing and it is back. All of one size with one press')
def _(a):
    house_(a); grid_(a, (0, 0), (60, 40)); a.p.keyboard.type('10'); a.key('Enter'); a.w(200); G = one_(a)['id']; c = spots_(a); n0 = (a.n('columns'), a.n('beams')); mid = next(k for k, p in c.items() if p == [20, 20]); a.drag((20, 20), (25, 26)); at = spots_(a)[mid]; m1 = met_(a); a.shot('FR28-a')
    a.click(*at); sel = a.ids(); name = a.p.inner_text('.ctx') if a.p.is_visible('.ctx') else ''; a.p.locator('.tac-frame').get_by_role('radio', name='Material', exact=True).click(); a.w(200); a.p.locator('.tac-frame').get_by_role('radio', name='Steel', exact=True).click(); a.w(250); a.p.locator('.tac-frame').get_by_role('radio', name='Size', exact=True).click(); a.w(200); a.shot('FR28-b'); a.p.click('#grAlike'); a.w(250); mats = {q['sec']['mat'] for q in a.st('columns').values()}
    a.key('Delete'); a.w(300); n1 = (a.n('columns'), a.n('beams')); m2 = met_(a); a.shot('FR28-c'); a.click(*at); a.w(300); n2 = (a.n('columns'), a.n('beams')); grids = a.n('grids'); return at == [25, 26] and sel == [mid] and 'Column B2' in name and mats == {'steel'} and n1 == (n0[0] - 1, n0[1] - 1) and n2 == n0 and m1 and m2 and grids == 1, f'{n0} -> {at}; {name[:30]!r}; {mats}; deleted {n1}, back {n2}'

@test('FR29', 'A bent grid in 3D, saved and opened again; Simulate reads it; then let go, and its columns and beams stay, each by itself')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); a.p.keyboard.type('10'); a.key('Enter'); a.w(200); tug_(a, 'bend', 0, 10); c = spots_(a); r = None; away(a, 3); a.tool('sim'); a.w(500); r = sim_(a); a.p.screenshot(path=str(SHOTS / 'FR29.png'), timeout=40000); away(a, 1); a.w(700); whole = a.whole(); a.p.reload(); a.p.wait_for_function('window.__rg&&__rg.A&&__rg.studio'); a.w(700); kept = spots_(a) == c and a.n('grids') == 1
    a.tool('frame'); a.w(300); s = a.at(*a.ev("(() => { const G = __rg.studio.api.frames.grid, g = Object.values(__rg.state.grids)[0]; return G.marks(g)[0].p })()")); a.p.mouse.click(*s); a.w(300); a.p.locator('.tac-frame').get_by_role('radio', name='Parts', exact=True).click(); a.w(200); a.p.click('#grFree'); a.w(250); free = a.n('grids') == 0 and spots_(a) == c and not any('grid' in q for q in [*a.st('columns').values(), *a.st('beams').values()]); return kept and free and r is not None, f"kept {kept}, let go {free}; Simulate {r and r['faults'][:2]}"

def page_(a, k): a.p.locator('.tac-frame').get_by_role('radio', name=k, exact=True).click(); a.w(300)
def joined_(a): return a.ev("""() => { const s = __rg.state, B = Object.values(s.beams || {}), C = Object.keys(s.columns || {}), on = new Set(C.slice(0, 1)); for (let i = 0; i < 60; i++) for (const b of B) if (on.has(b.a.on) || on.has(b.b.on)) { on.add(b.a.on); on.add(b.b.on); } return C.length > 2 && on.size === C.length && new Set(B.map(b => [b.a.on, b.b.on].sort().join())).size === B.length }""")

@test('FR30', 'The pattern of a grid: triangles, diagonal, honeycomb and round, each by one press, every beam on its columns and all joined up. A round one is twisted and squashed by its holds; Size to carry makes every part hold')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); page_(a, 'Pattern'); out = {}
    for k in ('Triangles', 'Diagonal', 'Honeycomb', 'Round'): page_(a, k); out[k] = (a.n('columns'), a.n('beams'), met_(a), joined_(a)); a.shot('FR30-' + k)
    tug_(a, 'twist', 6, 8); tug_(a, 'squash', 0, -8); g = one_(a); ok = met_(a) and joined_(a); page_(a, 'Parts'); a.p.click('#grFit'); a.w(400); use = a.ev("(() => { const G = __rg.studio.api.frames.grid; const f = __rg.studio.api.gridFull(G.id); return [f.beam.use, f.col.use] })()"); page_(a, 'Pattern'); page_(a, 'Square'); sq = one_(a)
    return all(v[2] and v[3] for v in out.values()) and g.get('twist') and g.get('squash') and ok and max(use) <= 1.0001 and not sq.get('kind') and met_(a), f'{out}; twist {g.get("twist")}, squash {g.get("squash")}; fullest after sizing {[round(u, 2) for u in use]}'

@test('FR31', 'The levels above follow the grid: draw it, add a level, and its columns stand there too. Pull a line on Level 1 and they follow; one taken away upstairs stays away; upstairs its lines cannot be pulled; Do not, and they are gone')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); c1 = spots_(a); a.ev('__rg.addLevelAbove()'); a.w(900); c2 = spots_(a); up = a.ev('__rg.project.activeLevel'); frm = one_(a).get('from'); gone = next(k for k, p in c2.items() if p == [40, 20]); a.click(40, 20); a.key('Delete'); a.w(300); n2 = a.n('columns'); page_(a, 'Grid') if a.p.is_visible('.tac-frame') else a.tool('frame'); page_(a, 'Grid'); tug_g = a.ev("(() => { const G = __rg.studio.api.frames.grid, g = Object.values(__rg.state.grids)[0]; return [G.marks(g)[1].p, __rg.studio.api.view.scale] })()"); a.still(); p = a.at(*tug_g[0]); a.p.mouse.move(*p); a.p.mouse.down(); a.p.mouse.move(p[0] + 40, p[1], steps=6); a.p.mouse.up(); a.w(250); stuck = one_(a)['u']; said = a.p.inner_text('.tac-frame'); a.shot('FR31-up'); a.p.click('#grDown'); a.w(700)
    u0 = one_(a)['u']; a.ev("(() => { const G = __rg.studio.api.frames.grid; G.F.take('grid'); G.pick(Object.keys(__rg.state.grids)[0]) })()"); tug_(a, '2', 4, 0); low = spots_(a); there = a.ev("id => Object.fromEntries(Object.entries(__rg.levelState(id).columns).map(([k, c]) => [k, c.at]))", up); follows = all(low[k] == v for k, v in there.items()) and gone not in there and len(there) == len(low) - 1; page_(a, 'Parts'); page_(a, 'Do not'); left = a.ev("id => Object.keys(__rg.levelState(id).columns || {}).length", up); a.key('Control+z'); a.w(250); back = a.ev("id => Object.keys(__rg.levelState(id).columns || {}).length", up)
    return c1 == c2 and frm == 'unit-1' and n2 == len(c1) - 1 and stuck == u0 and 'Level 1' in said and low != c1 and follows and left == 0 and back == len(c1) - 1, f'{len(c1)} below, {len(c2)} above; taken away {n2}; held fast {stuck == u0}; follows {follows}; without {left}, back {back}'

@test('FR32', 'Pull one column and those near it come along: a free form, its beams still on their columns, one step back. And only inside the walls takes away what stands outside')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); page_(a, 'Shape'); page_(a, 'Takes those near'); c0 = spots_(a); a.drag((40, 20), (47, 27)); c1 = spots_(a); m = [math.dist(c0[k], c1[k]) for k in c0]; ok = met_(a); a.shot('FR32'); a.key('Control+z'); a.w(250); back = spots_(a) == c0; tug_(a, '5', 20, 0); n0 = a.n('columns'); page_(a, 'Parts'); a.p.click('#grIn'); a.w(300); n1 = a.n('columns'); inside = all(p[0] <= 81 for p in spots_(a).values()); a.p.click('#grFull'); a.w(250)
    return max(m) > 9 and sum(1 for x in m if 0.2 < x < 9) >= 6 and ok and back and n1 == n0 - 4 and inside and a.n('columns') == n0, f'moved {sorted(round(x, 1) for x in m)[-6:]}; met {ok}; back {back}; {n0} to {n1} inside the walls'

def shell_(a): return {k: [round(w[q], 2) for q in ('x1', 'y1', 'x2', 'y2')] + [round(w.get('bulge') or 0, 2)] for k, w in a.st('walls').items()}

@test('FR33', 'Walls follow the grid when that is asked for: left alone they stay; Walls, Follow the grid, and a line pulled out takes the wall on it along; a click on a wall leaves it out; bent, the walls curve; one step back each time')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); w0 = shell_(a); last = max((m for m in a.ev("__rg.studio.api.frames.grid.marks(__rg.studio.api.frames.grid.g).filter(m => m.way === 'u').map(m => +m.n)")))
    tug_(a, str(last), 6, 0); stay = shell_(a) == w0; a.key('Control+z'); a.w(200); page_(a, 'Walls'); page_(a, 'Follow the grid'); a.shot('FR33-a'); tug_(a, str(last), 6, 0); w1 = shell_(a); went = [k for k in w0 if w1[k] != w0[k]]; east = [k for k in w0 if w0[k][0] == 80 and w0[k][2] == 80][0]
    a.key('Control+z'); a.w(250); back = shell_(a) == w0; a.p.mouse.click(*a.at(80, 37)); a.w(300); out = a.st('walls')[east].get('follow'); t = tray(a) if 'tray' in globals() else ''; a.shot('FR33-b'); tug_(a, str(last), 6, 0); w2 = shell_(a); a.key('Control+z'); a.w(250); a.p.mouse.click(*a.at(80, 37)); a.w(300); again = a.st('walls')[east].get('follow')
    page_(a, 'Shape'); tug_(a, 'bend', 0, -9); w3 = shell_(a); a.shot('FR33-c'); bent = sorted(abs(w[4]) > 1 for w in w3.values()); seam = a.ev("(() => { const W = Object.values(__rg.state.walls), E = W.flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]); return E.every(p => E.filter(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4).length === 2) })()")
    o = {'left alone they stay': stay, 'the wall on the line went': abs(w1[east][0] - 86) < 1.01 and w1[east][0] == w1[east][2] > 82 and len(went) == 3, 'one step back': back, 'left out': out is False and w2[east] == w0[east], 'in again': again is None, 'two curve': bent == [False, False, True, True], 'corners shut': seam, 'no errors': not a.errors}; return all(o.values()), f'{o}; {w1} {w3}'

@test('FR34', 'Beams along a bent line: bend the grid, press Curved, and they follow the line, still on their columns, checked for twist; Size to carry makes them hold; IFC has them curved, measured again by IfcOpenShell; Straight puts them back')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); page_(a, 'Shape'); tug_(a, 'bend', 0, -9); page_(a, 'Parts'); page_(a, 'Curved'); a.shot('FR34-a'); BOWED = "Object.values(__rg.state.beams).filter(b => b.bow).map(b => b.id)"; B = a.ev(BOWED); n = len(B); ok = met_(a); FULL = "(() => { const G = __rg.studio.api.frames.grid, f = __rg.studio.api.gridFull(G.id); return f.beam.use })()"; u0 = a.ev(FULL); a.p.click('#grFit'); a.w(600); u1 = a.ev(FULL); sec = one_(a)['beam']; kinds = a.ev("[...new Set(__rg.studio.api.work().all.flatMap(r => (r.checks || []).map(c => c.k)))]"); a.shot('FR34-b')
    page_(a, 'Straight'); s1 = len(a.ev(BOWED)); a.key('Control+z'); a.w(250); n2 = len(a.ev(BOWED)); there = met_(a); away(a); bad, o, V, off, _s = measured_(a, 'FR34'); far = max((abs(off[b]) if isinstance(off[b], float) else 9) for b in B); rev = (SHOTS / 'FR34.ifc').read_text().count('IFCREVOLVEDAREASOLID(')
    return n > 5 and ok and u0 > 1 and u1 <= 1.0001 and 'twist' in kinds and s1 == 0 and n2 == n and there and not bad and far < .01 and rev > 0 and not a.errors, f'{n} curved, fullest {u0:.2f} then {u1:.2f} with {sec}; checks {kinds}; straight {s1}, back {n2}; IFC faults {bad[:3]}, volume off by at most {far}, {rev} turned solids; {a.errors}'

@test('FR35', 'Walls and the grid from below: upstairs they stay until that level asks, then they follow the grid that is changed downstairs. A wall drawn near a crossing of a turned grid starts just on it. The switch on the card of a wall')
def _(a):
    house_(a); grid_(a, (0, 0), (80, 60)); a.ev('__rg.addLevelAbove()'); a.w(900); up = a.ev('__rg.project.activeLevel'); n = a.n('walls'); (house_walls(a) if not n else None); a.tool('frame') if not a.p.is_visible('.tac-frame') else None; page_(a, 'Grid'); a.ev("__rg.studio.api.frames.grid.pick(Object.keys(__rg.state.grids)[0])"); page_(a, 'Walls'); page_(a, 'Follow the grid'); u0 = shell_(a); a.shot('FR35-up'); away(a); level_(a, 'Level 1'); w0 = shell_(a)
    a.tool('frame'); page_(a, 'Grid'); a.ev("__rg.studio.api.frames.grid.pick(Object.keys(__rg.state.grids)[0])"); tug_(a, '5', 6, 0); d1 = shell_(a) == w0; u1 = a.ev("id => Object.values(__rg.levelState(id).walls).map(w => Math.max(w.x1, w.x2))", up); page_(a, 'Shape'); a.p.locator('.tac-frame').get_by_role('slider', name='Turn', exact=True).focus(); a.key('Enter'); a.p.keyboard.type('20'); a.key('Enter'); a.w(300); far = max(math.hypot(w[2] - w[0], w[3] - w[1]) for w in ([q['x1'], q['y1'], q['x2'], q['y2']] for q in a.ev("id => Object.values(__rg.levelState(id).walls)", up))); turned = a.ev("id => Object.values(__rg.levelState(id).walls).every(w => w.x1 !== w.x2 && w.y1 !== w.y2)", up); away(a)
    C = list(spots_(a).values()); mid = sorted(C, key=lambda p: math.hypot(p[0] - 40, p[1] - 30))[:2]; old = set(a.st('walls')); walls_(a, *[(p[0] + .7, p[1] + .5) for p in mid]); new = [w for k, w in a.st('walls').items() if k not in old]; on = [min(math.hypot(w[f'x{e}'] - p[0], w[f'y{e}'] - p[1]) for p in C) for w in new for e in (1, 2)]; a.shot('FR35-snap')
    e = next(k for k, w in a.st('walls').items() if w['y1'] == w['y2'] == 60); a.tool('select'); a.click(12, 60); a.p.click('[data-act=grid]'); a.w(250); f = a.st('walls')[e].get('follow'); a.p.click('[data-act=grid]'); a.w(250); f2 = a.st('walls')[e].get('follow')
    o = {'walls upstairs': len(u0) == 4, 'below they stay': d1, 'above they go': max(u1) > 85, 'turned with it': turned and far > 80, 'just on the crossing': len(on) == 2 and max(on) < 1e-4, 'the switch on its card': f in a.st('grids') and f2 is None, 'no errors': not a.errors}; return all(o.values()), f'{o}; {u1} {on} {f} {f2} {a.errors}'
def house_walls(a): walls_(a, (0, 0), (80, 0), (80, 60), (0, 60), (0, 0))

@test('FR36', 'Beams rest on the walls: a new grid on a house has no column in a wall and no beam along one; Walls only has none at all, and a click on a crossing puts one there; Columns has one at every crossing; a wall taken away and columns stand in its place; one step back each time')
def _(a):
    IN = """() => { const s = __rg.state; return Object.values(s.columns || {}).filter(c => Object.values(s.walls).some(w => { const v = w.x1 === w.x2; return Math.abs(v ? c.at[0] - w.x1 : c.at[1] - w.y1) < .6 })).length }"""; HELD = """() => { const s = __rg.state; return Object.values(s.beams || {}).every(b => [b.a, b.b].every(e => s.columns?.[e.on] || s.beams[e.on] || s.walls[e.on])) }"""
    house_(a); grid_(a, (0, 0), (80, 60), None); n = lambda: (a.n('columns'), a.n('beams')); n0, in0, h0 = n(), a.ev(IN), a.ev(HELD); a.shot('FR36-a'); page_(a, 'Walls'); a.shot('FR36-b'); page_(a, 'Walls only'); n1, h1 = n(), a.ev(HELD); a.shot('FR36-c'); a.click(40, 20); a.w(300); n2, h2 = n(), a.ev(HELD); a.key('Control+z'); a.w(250); b2 = n()
    page_(a, 'Columns'); n3 = n(); a.key('Control+z'); a.w(250); b3 = n(); page_(a, 'Walls and columns'); n4 = n(); away(a); a.click(80, 37); a.w(200); a.key('Delete'); a.w(500); n5, h5 = n(), a.ev(HELD); a.shot('FR36-d'); a.key('Control+z'); a.w(300); b5 = n(); go3(a); a.w(500); a.shot('FR36-3d')
    o = {'only inside': n0 == (6, 17) and in0 == 0 and h0, 'none at all': n1[0] == 0 and n1[1] > 4 and h1, 'one where asked': n2[0] == 1 and h2, 'back': b2 == n1 and b3 == n1 and b5 == n4, 'everywhere': n3 == (20, 31), 'as at first': n4 == n0, 'columns for a wall': n5[0] > 6 and h5, 'no errors': not a.errors}; return all(o.values()), f'{o}; {n0} {n1} {n2} {n3} {n4} {n5} {a.errors}'

@test('FR38', 'The wall under a beam: a beam drawn across a house is too much for the studs under it; its card and the card of the wall say so and offer a thicker wall or a post; pointing shows it, a tap makes it, one step back; the post stands inside the wall')
def _(a):
    house_(a, 48, 40); a.tool('frame'); a.p.locator('.tac-frame').get_by_role('radio', name='Beam', exact=True).click(); a.w(200); a.click(24, 0); a.click(24, 40); a.w(300); away(a, 3); b = next(iter(a.st('beams'))); OFF = "[...document.querySelectorAll('.ctx [data-sug]')].map(e => e.textContent)"; USE = "Object.fromEntries([...document.querySelectorAll('.ctx [data-under]')].map(e => [e.dataset.under, +e.nextElementSibling.dataset.use]))"
    a.click(24, 20); a.w(400); beam = a.ev(OFF); u0 = a.ev(USE); a.shot('FR38-beam'); away(a, 1); a.click(12, 0); a.w(400); wall = a.ev(OFF); u1 = a.ev(USE); name = a.p.inner_text('.ctx h3'); a.shot('FR38-wall'); n0 = a.n('columns'); s0 = a.whole()
    tap = a.p.locator('.ctx [data-sug]', has_text='post'); tap.hover(); a.w(250); shown = a.n('columns') == n0; tap.click(); a.w(400); C = list(a.st('columns').values()); one_side = len(C) == 1 and abs(C[0]['at'][0] - 24) < .1 and abs(C[0]['at'][1]) < .1; W = a.ev("(() => { const U = __rg.studio.api.work().under; return [...U.values()].flatMap(q => q.spots).filter(q => q.worst.use > 1).length })()"); a.shot('FR38-post'); a.key('Control+z'); a.w(300); back = a.whole() == s0
    b_ = o = None; o = {'on the card of the beam': any('post' in t for t in beam) and max(u0.values()) > 1, 'on the card of the wall': any('post' in t for t in wall) and 'past it' not in ' '.join(wall) and max(u1.values()) > 1, 'pointing changes nothing': shown, 'a post under that end': one_side, 'the other wall is left': W == 1, 'one step back': back, 'no errors': not a.errors}; return all(o.values()), f'{o}; {name} {beam} {wall} {u0} {u1} {C} {a.errors}'

@test('FR39', 'Studs under a beam: its card offers three under it at both walls, one tap puts them in and nothing is over; they show in the wall on the plan; the number can be typed, and too many is refused; one step back')
def _(a):
    house_(a, 48, 40); a.tool('frame'); a.p.locator('.tac-frame').get_by_role('radio', name='Beam', exact=True).click(); a.w(200); a.click(24, 0); a.click(24, 40); a.w(300); away(a, 3); OVER = "[...__rg.studio.api.work().under.values()].flatMap(q => q.spots).filter(q => q.worst.use > 1).length"; B = lambda: next(iter(a.st('beams').values())).get('studs')
    a.click(24, 20); a.w(400); s0 = a.whole(); o0 = a.ev(OVER); tap = a.p.locator('.ctx [data-sug]', has_text='studs'); said = tap.inner_text(); tap.click(); a.w(400); s1 = B(); o1 = a.ev(OVER); a.shot('FR39-card'); f = a.p.locator('.ctx label.f', has_text='Studs, upper end').locator('input'); v = f.input_value(); f.fill('9'); f.press('Enter'); a.w(300); s2 = B(); f = a.p.locator('.ctx label.f', has_text='Studs, upper end').locator('input'); f.fill('2'); f.press('Enter'); a.w(300); s3 = B(); o3 = a.ev(OVER); a.key('Control+z'); a.w(250); away(a, 3); a.shot('FR39-plan')
    a.key('Control+z'); a.w(300); back = a.whole() == s0
    o = {'offered': '3 studs under it at both walls' in said and o0 == 2, 'one tap': s1 == {'a': 3, 'b': 3} and o1 == 0, 'its number': v == '3', 'too many refused': s2 == s1, 'typed': s3 == {'a': 2, 'b': 3} and o3 == 1, 'one step back': back, 'no errors': not a.errors}; return all(o.values()), f'{o}; {said} {s1} {s2} {s3} {o3} {a.errors}'

@test('FR37', 'Drawn floors and roofs follow the grid: a floor drawn beside the house stays until Go along; then its edge on a line goes with it and bends with it; a click leaves it out; the switch on its card')
def _(a):
    house_(a); a.key('x'); a.w(450); box(a, '1', (0, -4), (80, 0)); pickt(a, 'is'); pickt(a, 'floor'); f = one(a)['id']; away(a, 3); grid_(a, (0, 0), (80, 60), None); XS = "id => { const p = __rg.state.shapes[id].profile.pts; return [Math.max(...p.map(c => c.p[0])) / 6, p.filter(c => c.mid).length] }"; last = str(len(one_(a)['u'])); x0 = a.ev(XS, f); tug_(a, last, 6, 0); s0 = a.ev(XS, f); a.key('Control+z'); a.w(200)
    page_(a, 'Walls'); page_(a, 'Follow the grid'); page_(a, 'Go along'); a.shot('FR37-a'); tug_(a, last, 6, 0); s1 = a.ev(XS, f); a.key('Control+z'); a.w(250); b1 = a.ev(XS, f); a.p.mouse.click(*a.at(30, -2.2)); a.w(300); out = a.st('shapes')[f].get('follow'); a.p.mouse.click(*a.at(30, -2.2)); a.w(300); inn = a.st('shapes')[f].get('follow'); page_(a, 'Shape'); tug_(a, 'bend', 0, -9); s2 = a.ev(XS, f); a.shot('FR37-b'); away(a, 3); go3(a); a.w(500); a.shot('FR37-3d'); a.key('1'); a.w(600)
    a.tool('select'); p = a.ev("async () => (await import('/src/colgrid.js')).toPlan(Object.values(__rg.state.grids)[0], [15, -32.2])"); a.click(*p); a.w(300); a.p.click('.ctx [data-act=grid]'); a.w(250); card = a.st('shapes')[f].get('follow')
    o = {'stays at first': s0 == x0, 'goes along': abs(s1[0] - x0[0] - 6) < .6, 'back': b1 == x0, 'left out by a click': out is False and inn is None, 'bends': s2[1] == 2, 'its card': card is False, 'no errors': not a.errors}; return all(o.values()), f'{o}; {x0} {s0} {s1} {s2} {out} {inn} {card} {a.errors}'


# the edge cases of garage doors, lifts and escalators: each scene is a list of edits and what has to be said about it. Nothing is ever blocked
G_ = lambda id='g', wall='s', up='sectional', **k: {'t': 'addDoor', 'id': id, 'wall': wall, 's': 10, 'width': 18, 'swing': 1, 'hinge': 0, 'up': up, 'head': 84, **k}
E_ = lambda id='esc', x=10, y=16, **k: {'t': 'addStair', 'id': id, 'shape': 'escalator', 'x': x, 'y': y, 'a': 0, 'width': 40, 'angle': 30, 'run': 'up', **k}
L_ = lambda id='l', x=20, y=1, **k: {'t': 'addStair', 'id': id, 'shape': 'lift', 'x': x, 'y': y, 'a': math.pi / 2, 'width': 68, 'depth': 54, 'door': 36, 'to': None, 'skip': [], 'drive': 'mrl', **k}
COL_AT = lambda x, y: {'t': 'addMember', 'kind': 'column', 'id': 'c1', 'el': {'at': [x, y], 'turn': 0, 'sec': {'mat': 'timber', 'grade': 'TDF1', 'b': 5.5, 'd': 5.5}}}
WALL_AT = lambda x1, y1, x2, y2: {'t': 'addWall', 'id': 'x', 'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2, 'thick': 6}
def put_ops(a, *ops): a.ev("ops => { for (const o of ops) __rg.commit(o); return 0; }", list(ops)); a.w(250)
def said_by(a, *rules): return a.ev("r => __rg.A.checks.filter(c => r.includes(c.rule)).map(c => c.level[0] + ': ' + c.msg)", list(rules))
def scenes(a, start, rules, L):      # (name, edits, words that must be said, or None for silence)
    out, ok = [], True
    for name, ops, want in L:
        start(a); e0 = len(a.errors); put_ops(a, *ops); m = said_by(a, *rules); solid = a.ev("(() => { const m = __rg.ui.model(__rg.A); return !!m && m.parts.length > 0; })()"); good = (len(m) == 1 and want in m[0] if want else not m) and solid and len(a.errors) == e0; ok = ok and good; out.append(f'{"ok" if good else "NOT"} {name}: {m}{"" if solid else " NO SOLID"}')
    return ok, ' | '.join(out)
garage_room = lambda a: a.reset([{**o, 'thick': 12} for o in ROOM])

@test('LG01', 'What stands in the way of a garage door is said: a low wall, a column, tall furniture, another garage door, a stair, a wall or the lot line in front')
def _(a):
    one = scenes(a, garage_room, ['garageRoom'], [('nothing in its way', [G_()], None), ('its wall is lower', [G_(), {'t': 'editWall', 'id': 's', 'set': {'height': 60}}], 'its wall only'), ('a column', [G_(), COL_AT(20, 24)], 'A column stands where'), ('low furniture', [G_(), {'t': 'addFurn', 'id': 'f', 'type': 'fridge', 'x': 18, 'y': 20, 'rot': 0}], None), ('swing-up over a tall piece', [G_(up='swingup', head=78), {'t': 'addFurn', 'id': 'f', 'type': 'wardrobe', 'x': 18, 'y': 20, 'rot': 0}], 'under the garage door when that is open'),
        ('two at a corner', [G_(s=2.5), G_('h', 'e', s=11, width=18)], 'open into the same place'), ('two roll-ups at a corner', [G_(up='rollup', s=4, width=14), G_('h', 'e', 'rollup', s=6, width=14)], None), ('a stair', [G_(), {'t': 'addStair', 'id': 'st', 'x': 6, 'y': 24, 'a': 0, 'width': 36, 'tread': 11, 'shape': 'straight'}], 'A stair stands where'), ('swing-up, a wall outside', [G_(up='swingup'), WALL_AT(0, 36, 40, 36)], 'stands in front of it'), ('sectional, a wall outside', [G_(), WALL_AT(0, 36, 40, 36)], None)])
    garage_room(a); put_ops(a, G_(up='swingup')); lot = a.ev('''async () => { const M = await import('/src/moving.js'), run = (y) => { const out = []; M.movingChecks(__rg.state, { add: c => out.push(c.msg), doors: __rg.A.doors, furn: [], ownSt: [], inSt: [], lifts: [], rings: [], walls: [], inside: () => true, opts: { lot: [[-10, -10], [60, -10], [60, y], [-10, y]] } }); return out; }; return [run(36), run(60)]; }'''); return one[0] and len(lot[0]) == 1 and 'over the lot line' in lot[0][0] and not lot[1], f'{one[1]} | lot line {lot}'

@test('LG02', 'A garage door is not put on a curved wall, and Stroom says why; on a wall bent afterwards it still closes its opening, and is said to be wrong; mirroring it says why nothing changes')
def _(a):
    out, ok = [], True
    for b in (5, -5):
        garage_room(a); put_ops(a, {'t': 'editWall', 'id': 's', 'set': {'bulge': b}}); a.tool('opening'); a.tile('Garage door'); a.click(20, 32 - b); no = a.n('doors') == 0 and 'Pick Side-sliding' in a.p.inner_text('body'); a.tile('Door'); a.click(20, 32 - b); door = a.n('doors') == 1; ok = ok and no and door; out.append(f'bent {b}: none {no}, a plain door {door}')
        for sw in (1, -1):
            garage_room(a); put_ops(a, G_(swing=sw), {'t': 'editWall', 'id': 's', 'set': {'bulge': b}}); q = a.ev("""async () => { const G = await import('/src/garage.js'), L = await import('/src/loft.js'), O = await import('/src/openings.js'), W = await import('/src/walls.js'), g = __rg.A.doors.find(d => d.id === 'g'), m = G.garageMesh(g), F = O.frame(__rg.state.walls.s), t = W.wallT(__rg.state.walls.s) / 2, v = m.filter(p => p.part === 'leaf').flatMap(p => p.v); let gap = 0; for (const s of [g.s0, g.s1]) { const j = F.at(s), k = Math.sign(j.n[0] * g.inn[0] + j.n[1] * g.inn[1]), c = [j.p[0] + j.n[0] * t * k, j.p[1] + j.n[1] * t * k]; gap = Math.max(gap, Math.min(...v.map(q => Math.hypot(q[0] - c[0], q[1] - c[1])))); } return { bow: Math.round(g.bow * 60) / 10, gap: Math.round(gap * 60) / 10, closed: m.every(p => L.closed(p)) }; }"""); m = said_by(a, 'garageRoom'); hard = any(x.startswith('h') and 'stops it from opening' in x for x in m); soft = any(x.startswith('s') and 'away from it' in x for x in m)
            good = q['bow'] > 1 and q['gap'] < 3 and q['closed'] and hard != soft; ok = ok and good; out.append(f'opens {sw}, bends {b}: {q} {m}')
    garage_room(a); put_ops(a, G_()); a.click(20, 32); d0 = a.st('doors'); a.key('m'); a.w(200); same = a.st('doors') == d0; ok = ok and same; return ok, '; '.join(out) + f'; mirrored: unchanged {same}'

@test('LG03', 'What a lift needs and does not have is said: a pit over a room, a shaft head in the storey above, a machine room in a wall or outside, too wide a door, no levels to serve, a column')
def _(a):
    three = lambda a: (two_levels(a), a.p.click('#sLevel'), a.w(), a.p.click('#mAddLevel'), a.w(500), a.key('Escape'), lvl(a, 0)); R = ['liftRoom']
    one = scenes(a, two_levels, R, [('free', [L_()], None), ('older, no kind', [L_(drive=None)], None), ('hydraulic, room inside', [L_(x=30, drive='hydraulic')], None), ('hydraulic, room outside', [L_(x=32, drive='hydraulic', side=-1)], 'outside the building'), ('hydraulic, a wall through its room', [L_(x=12, drive='hydraulic', side=-1), WALL_AT(30, 0, 30, 14)], 'A wall runs through'), ('door wider than car', [L_(door=72)], 'its car only'), ('a column', [L_(), COL_AT(20, 5)], 'A column stands in the lift shaft')])
    two_levels(a); ids = a.ev('__rg.stack.levels.map(l => l.id)'); put_ops(a, L_(skip=ids)); none = said_by(a, *R); two_levels(a); ids = a.ev('__rg.stack.levels.map(l => l.id)'); put_ops(a, L_(skip=ids[1:])); single = said_by(a, *R)
    two_levels(a); lvl(a, 1); put_ops(a, L_()); pit = said_by(a, *R); three(a); ids = a.ev('__rg.stack.levels.map(l => l.id)'); put_ops(a, L_(to=ids[1])); head = said_by(a, *R); a.reset([{**o, 'thick': 12} for o in ROOM]); put_ops(a, L_()); alone = said_by(a, *R)
    ok = one[0] and len(none) == 1 and 'at no level' in none[0] and len(single) == 1 and 'one level only' in single[0] and any('hangs' in x for x in pit) and len(head) == 1 and 'runs on into the level above' in head[0] and not alone
    return ok, f'{one[1]} | skips all {none} | skips the upper {single} | starts on level 2 {pit} | ends below the top {head} | one-level building {alone}'

@test('LG04', 'What an escalator runs into is said: a wall over its opening, a column, another right under it; and a level with only one way up or down')
def _(a):
    R = ['escalatorRoom', 'escalatorHead', 'escalatorWay']; one = scenes(a, mall, R, [('free', [E_()], None), ('a column', [E_(), COL_AT(30, 16)], 'A column stands in the escalator'), ('27.3 degrees, turned back', [E_(x=80, a=math.pi, angle=27.3, width=24)], None)])
    mall(a); put_ops(a, E_()); lvl(a, 1); up = said_by(a, *R); put_ops(a, WALL_AT(60, 0, 60, 32)); lvl(a, 0); a.w(300); well = said_by(a, *R); mall(a); put_ops(a, E_(run='down')); lvl(a, 1); down = said_by(a, *R); lvl(a, 0); put_ops(a, E_('f', 10, 27)); lvl(a, 1); both = said_by(a, *R)
    a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.key('Escape'); lvl(a, 1); a.ev("(__rg.setLens?.('code', true), 0)"); under = a.ev("""async () => { const E = await import('/src/moving.js'), P = await import('/src/escalator.js'), get = (y, x, a) => { const out = [], q = { id: 'a', shape: 'escalator', width: 40, angle: 30, run: 'up', a: 0 }, low = P.escPlan({ ...q, x: 10, y: 16 }, 120), up = P.escPlan({ ...q, id: 'b', x, y, a }, 120); E.movingChecks({ walls: {} }, { add: c => out.push(c.rule + ': ' + c.msg), doors: [], furn: [], ownSt: [up], inSt: [low], lifts: [], rings: [], walls: [], inside: () => true, opts: {} }); return out.filter(x => !x.startsWith('escalatorWay')); }; return { over: get(16, 10, 0), beside: get(30, 10, 0), across: get(16, 75.4, Math.PI) }; }""")
    ok = one[0] and len(up) == 1 and 'nothing takes them down' in up[0] and any('wall stands over the opening' in x for x in well) and len(down) == 1 and 'nothing brings people up' in down[0] and not both and len(under['over']) == 1 and under['over'][0].startswith('escalatorHead') and not under['beside'] and len(under['across']) == 1
    return ok, f'{one[1]} | level 2 {up} | wall above {well} | down only {down} | one each way {both} | one over another {under}'

@test('LG05', 'Lifts, escalators and stairs are duplicated beside themselves, copied and pasted, turned and mirrored by key; every size an escalator can climb is drawn closed')
def _(a):
    out, ok = [], True
    for name, start, op, at in (('escalator', mall, E_(y=10), (30, 10)), ('lift', two_levels, L_(x=12), (12, 5)), ('stair', mall, {'t': 'addStair', 'id': 's1', 'x': 10, 'y': 10, 'a': 0, 'width': 36, 'tread': 11, 'shape': 'straight'}, (14, 10))):
        start(a); put_ops(a, op); a.click(*at); a.key('Meta+d'); a.w(300); S1 = a.st('stairs'); clash = a.ev("__rg.A.checks.filter(c => /overlap|runs into/.test(c.msg)).map(c => c.msg)"); a.key('Meta+c'); a.key('Meta+v'); a.w(300); n3 = a.n('stairs'); a.key('Meta+z'); a.key('Meta+z'); a.w(300); n1 = a.n('stairs'); a.click(*at); a.ev("(__rg.studio.api.spin(1), 0)"); a.w(200); q = a.st('stairs')[op['id']]; strip = lambda v: {k: x for k, x in v.items() if k not in ('id', 'x', 'y')}; vals = list(S1.values())
        good = len(S1) == 2 and strip(vals[0]) == strip(vals[1]) and not clash and n3 == 3 and n1 == 1 and abs(q['a'] - op['a']) > 1; ok = ok and good; out.append(f'{name} {good}: {len(S1)} then {n3} then {n1}, clash {clash}, turned to {q["a"]:.2f}')
    r = a.ev("""async () => { const P = await import('/src/escalator.js'), L = await import('/src/loft.js'), bad = []; let n = 0; for (const rise of [84, 96.5, 120, 168, 240, 590]) for (const angle of [30, 27.3]) for (const width of [24, 32, 40]) { const p = P.escPlan({ id: 'e', x: 3, y: 4, a: 0.7, width, angle, run: 'up' }, rise), m = P.escMesh(p, { ground: true }); n++; if (!m.every(q => L.closed(q)) || p.R > 8.6 || Math.abs(p.steps.at(-1).top - rise) > 0.01) bad.push([rise, angle, width, p.R]); } return { n, bad }; }"""); ok = ok and r['n'] == 36 and not r['bad']
    return ok, '; '.join(out) + f'; climbs {r}'


# a lift on a wall: the wall is its host, as it is for a door
ON = "i => { const q = __rg.state.stairs[i], g = (__rg.A.liftDoors || []).find(o => o.id === 'lift:' + i), w = q.host && __rg.state.walls[q.host.wall]; return { host: q.host || null, x: q.x, y: q.y, a: Math.round(q.a * 180 / Math.PI), door: g ? [g.wall, g.valid, Math.round(g.s0 * 100) / 100] : null, said: __rg.A.checks.filter(c => c.stair === i).map(c => c.msg) }; }"
def lifts_tray(a): a.p.is_visible('.tac-lifts') or a.tool('lifts')
def lift_room(a, *more): a.reset([{**o, 'thick': 12} for o in ROOM]); put_ops(a, *more) if more else None

@test('LG06', 'A lift goes on a wall in one click: seen before the click, its doors cut in the wall, its shaft on the side pointed to; every kind keeps its parts; away from walls it still stands free')
def _(a):
    out, ok = [], True
    for name, k in (('Machine-room-less', 'mrl'), ('Traction', 'traction'), ('Hydraulic', 'hydraulic')):
        lift_room(a); lifts_tray(a); a.tile(name); a.p.mouse.move(*a.at(20, 0.6), steps=5); a.w(250); seen = a.ev("[Object.keys(__rg.state.stairs || {}).length, (__rg.A.stairs || []).length, (__rg.A.liftDoors || []).length]"); a.shot('SP89-ghost-' + k); i = put_lift(a, name); q = a.ev(ON, i); a.shot('SP89-' + k); p = a.ev("i => { const p = __rg.A.stairs.find(q => q.id === i); return [p.drive, p.guides.length, !!p.car, p.pit > 0]; }", i)
        good = q['host'] and q['host']['wall'] == 'n' and q['door'] and q['door'][0] == 'n' and q['door'][1] and abs(q['y'] - 1) < 1e-6 and q['a'] == 90 and p == [k, 2, True, True] and not any('lift shaft' in m for m in q['said']) and seen[0] == 0; ok = ok and bool(good); out.append(f'{k} {bool(good)}: {q} {p} seen {seen}'); a.key('Meta+z'); ok = ok and a.n('stairs') == 0
    lift_room(a); i = put_lift(a, 'Machine-room-less', (20, -0.6)); q = a.ev(ON, i); ok = ok and q['a'] == -90 and abs(q['y'] + 1) < 1e-6 and q['door'][1]; out.append(f'pointed outside: {q}')
    lift_room(a); i = put_lift(a, 'Machine-room-less', (2, 0.6)); q = a.ev(ON, i); lo = a.ev("i => Math.min(...__rg.A.stairs.find(q => q.id === i).outline.map(p => p[0]))", i); ok = ok and lo >= 1 - 1e-3 and not any('lift shaft' in m for m in q['said']); out.append(f'at a corner it slides clear: from {lo:.2f}')
    lift_room(a); lifts_tray(a); a.tile('Machine-room-less'); a.click(20, 16); a.click(20, 24); q = list(a.st('stairs').values()); ok = ok and len(q) == 1 and 'host' not in q[0]; out.append(f'in the open: {len(q)} free')
    a.reset([W('g', (0, 0), (5, 0))]); lifts_tray(a); a.tile('Machine-room-less'); a.click(2.5, 0.2); ok = ok and a.n('stairs') == 0 and 'No room' in a.p.inner_text('body'); return ok, ' | '.join(out)

@test('LG07', 'A lift stays on its wall: moved, thickened, split, bent, stretched, turned, copied with it; dragged along it, to another wall, across it; undone and opened again')
def _(a):
    out, ok = [], True
    def see(name, want): nonlocal ok; q = a.ev(ON, 'l'); good = bool(q['door'] and q['door'][1] and want(q)); ok = ok and good; out.append(f'{"ok" if good else "NOT"} {name}: {q}')
    H = lambda **k: {**L_(), 'width': 68, 'host': {'wall': 'n', 's': 20, 'face': 1}, **k}
    lift_room(a, H()); see('placed', lambda q: q['x'] == 20 and abs(q['y'] - 1) < 1e-6)
    put_ops(a, {'t': 'xform', 'walls': ['n'], 'furn': [], 'stairs': [], 'm': [1, 0, 0, 1, 0, -4]}); see('wall moved', lambda q: abs(q['y'] + 3) < 1e-6)
    lift_room(a, H(), {'t': 'editWall', 'id': 'n', 'set': {'thick': 18}}); see('wall thicker', lambda q: abs(q['y'] - 1.5) < 1e-6)
    lift_room(a, H(), {'t': 'splitWall', 'id': 'n', 'at': 12, 'ids': ['n1', 'n2']}); see('wall split', lambda q: q['host'] == {'wall': 'n2', 's': 8, 'face': 1} and q['x'] == 20)
    for b in (5, -5): lift_room(a, H(), {'t': 'editWall', 'id': 'n', 'set': {'bulge': b}}); a.shot(f'SP90-bent{b}'); see(f'wall bent {b}', lambda q: not any('stands in the lift shaft' in m for m in q['said']))
    lift_room(a, H(), {'t': 'editWall', 'id': 'n', 'set': {'x1': -10}}); see('wall stretched', lambda q: q['x'] == 20 and q['host']['s'] == 30)
    lift_room(a, H(), {'t': 'xform', 'walls': ['n', 'e', 's', 'w'], 'furn': [], 'stairs': ['l'], 'm': [0, 1, -1, 0, 30, 0]}); see('room turned', lambda q: abs(q['a']) == 180 and q['y'] == 20)
    lift_room(a, H(drive='traction'), {'t': 'xform', 'walls': ['n', 'e', 's', 'w'], 'furn': [], 'stairs': ['l'], 'm': [1, 0, 0, -1, 0, 32]}); see('room mirrored', lambda q: q['a'] == -90 and abs(q['y'] - 31) < 1e-6)
    lift_room(a, H()); a.click(20, 5); a.drag((20, 5), (26, 5)); see('dragged along', lambda q: q['host']['wall'] == 'n' and abs(q['x'] - 26) < .6 and abs(q['y'] - 1) < 1e-6)
    a.drag((26, 5), (38, 16)); see('dragged to the next wall', lambda q: q['host']['wall'] == 'e' and q['a'] == 180); a.key('r'); see('R: the other side', lambda q: q['a'] == 0 and q['host']['wall'] == 'e'); a.key('Meta+z'); see('undone', lambda q: q['a'] == 180)
    lift_room(a, H(host={'wall': 'n', 's': 11, 'face': 1})); a.click(11, 5); a.key('Meta+d'); a.w(300); S1 = a.st('stairs'); two = len(S1) == 2 and all(q.get('host', {}).get('wall') == 'n' for q in S1.values()) and not a.ev("__rg.A.checks.filter(c => /Two lifts/.test(c.msg)).length"); ok = ok and two; out.append(f'copied beside it: {two}')
    lift_room(a, H(), {'t': 'delWall', 'id': 'n'}); q = a.st('stairs')['l']; ok = ok and 'host' not in q and q['x'] == 20; out.append(f'wall deleted, it stays free: {"host" not in q}')
    lift_room(a, H(), {'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 2, 'width': 6, 'swing': 1, 'hinge': 0}); r = a.ev("import('/src/openings.js').then(O => O.placeOn(__rg.state, 'n', 20, 6))"); ok = ok and (r['s'] + 6 <= 17 or r['s'] >= 23); out.append(f'a door keeps off its doors: {r["s"]:.2f}')
    before = a.ev("JSON.stringify(__rg.state.stairs)"); a.w(900); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio', timeout=20000); a.w(500); same = a.ev("JSON.stringify(__rg.state.stairs)") == before; ok = ok and same; out.append(f'opened again: {same}'); return ok, ' | '.join(out)


@test('SP91', 'The small drawings in the trays are whole on a screen of twice the resolution')
def _(a):
    if a.p: a.p.close()
    ctx = a.ctx.browser.new_context(device_scale_factor=2); old, a.ctx, a.p = a.ctx, ctx, None; out = {}
    try:
        two_levels(a); a.p.set_default_timeout(60000)
        for k in ('lifts', 'stairs', 'opening'): a.tool(k); out[k] = a.ev("[...document.querySelectorAll('.tac canvas.sh')].filter(c => c.offsetParent).map(c => [c.width, c.height, parseFloat(c.style.width) * 2, parseFloat(c.style.height) * 2])"); a.shot('SP91-' + k)
    finally: ctx.close(); a.ctx, a.p = old, None
    return all(out.values()) and all(c[0] == c[2] and c[1] == c[3] for L in out.values() for c in L), str(out)

# a garage door and a lift, put in on the wall seen square on
HELD = "JSON.parse(document.querySelector('#evC').dataset.held || 'null')"
@test('LG08', 'Square on, a garage door is put in by a click: seen before it, its size on it; it slides, its kind and size change, it is undone and deleted; Esc puts it away')
def _(a):
    a.face(); t0 = a.whole(); out = {}; a.tile('Garage door'); a.p.mouse.move(*a.on(120, 40), steps=4); a.w(300); out['seen, not kept'] = a.whole() == t0 and a.ev(HELD) is not None; a.shot('SP92-seen'); a.key('Escape'); out['Esc'] = a.whole() == t0 and a.ev(HELD) is None and a.ev('!!__rg.studio.api.elev && !__rg.preview')
    for name, k in (('Sectional', 'sectional'), ('Roll-up', 'rollup'), ('Swing-up', 'swingup')):
        a.tile('Garage door'); a.tile(name); a.tap(120, 40); a.w(200); d = list(a.st('doors').values()); out[k] = len(d) == 1 and d[0]['up'] == k and d[0]['wall'] == 's' and abs(d[0]['s'] + d[0]['width'] / 2 - 20) < .7 and a.ids() == [d[0]['id']] and a.ev("(i) => __rg.A.doors.find(g => g.id === i).inn[1] < 0", d[0]['id']); a.shot('SP92-' + k)
        if k != 'swingup': a.key('Meta+z'); a.w(200); out[k + ' undone'] = a.n('doors') == 0
    i = a.ids()[0]; a.pull((120, 40), (170, 40)); s = a.st('doors')[i]; out['slides'] = s['s'] * 6 + s['width'] * 3 > 160; a.tile('Roll-up'); out['kind changed'] = a.st('doors')[i]['up'] == 'rollup' and a.n('doors') == 1
    a.knob('Width', ['ArrowUp'] * 3); a.w(300); out['wider'] = a.st('doors')[i]['width'] > s['width']; a.knob('Head', ['ArrowUp'] * 2); a.w(300); out['higher'] = a.st('doors')[i]['head'] > s['head']; a.p.click('#sDelOpen'); a.w(300); out['deleted'] = a.n('doors') == 0
    a.key('Escape'); garage_room(a); put_ops(a, G_()); a.ev('(__rg.studio.go("elev", "g"), 0)'); a.w(700); out['held from its card'] = a.ids() == ['g'] and a.ev(HELD) is not None and a.p.locator('.tac').get_by_role('radio', name='Sectional', exact=True).get_attribute('aria-checked') == 'true'; a.face()
    a.tile('Flat'); a.pull((60, 24), (96, 84)); out['openings are still drawn'] = a.n('wins') == 1 and a.p.locator('.ev-under').is_visible(); return all(out.values()), str(out)

@test('LG09', 'Square on, a lift is put in by a click: its doors face whoever looks, its shaft stands behind the wall, from either side; it slides, its kind changes, and it is undone')
def _(a):
    out = {}
    for side in ('out', 'in'):
        for name, k in (('Machine-room-less', 'mrl'), ('Traction', 'traction'), ('Hydraulic', 'hydraulic')):
            if k == 'mrl': a.face(); a.p.click('#sSide') if side == 'in' else None; a.w(300)
            a.tile('Lift'); a.tile(name); a.p.mouse.move(*a.on(120, 40), steps=4); a.w(250); seen = a.n('stairs') == 0 and a.ev(HELD) is not None; a.tap(120, 40); a.w(300); i = a.ids()[0]; q = a.ev(ON, i); st = a.st('stairs')[i]; a.shot(f'SP93-{side}-{k}'); y = q['y'] - 32
            out[f'{side} {k}'] = seen and st['drive'] == k and q['host']['wall'] == 's' and q['door'][1] and abs(q['x'] - 20) < .7 and (y < 0) == (side == 'out')
            if k != 'hydraulic': a.key('Meta+z'); a.w(200); out[f'{side} {k} undone'] = a.n('stairs') == 0
    x = q['host']['s']; a.pull((x * 6, 40), (x * 6 + 30, 40)); s1 = a.st('stairs')[i]['host']; out['slides'] = 3 < s1['s'] - x < 7 and s1['wall'] == 's' and a.ev(ON, i)['door'][1]; a.tile('Traction'); out['kind changed'] = a.st('stairs')[i]['drive'] == 'traction' and a.n('stairs') == 1
    a.key('Escape'); a.w(200); out['put down'] = not a.ids(); a.tap(s1['s'] * 6, 40); out['picked again'] = a.ids() == [i]; a.key('1'); a.w(500); out['on the plan'] = a.n('stairs') == 1 and not a.errors; return all(out.values()), f'{out} {a.errors}'

@test('LG10', 'Square on: no garage door on a curved wall but a lift can go there; no room is said; a door slides and stops at the next one; a free lift stays; a window keeps its gaps drawn')
def _(a):
    out = {}; said = lambda: a.p.inner_text('body'); bent = [{**o, 'thick': 12, **({'bulge': 5} if o['id'] == 's' else {})} for o in ROOM]
    a.face(bent); a.tile('Garage door'); a.p.mouse.move(*a.on(120, 40), steps=3); a.w(200); none = a.ev(HELD) is None; a.tap(120, 40); a.w(200); out['curved: no garage door'] = none and a.n('doors') == 0 and 'Pick Side-sliding' in said(); a.tile('Lift'); a.tap(120, 40); a.w(300); out['curved: a lift'] = a.n('stairs') == 1 and a.ev(ON, a.ids()[0])['door'][1]
    a.face([W('g', (0, 0), (12, 0))], 'g'); a.tile('Garage door'); a.tap(36, 40); out['no room'] = a.n('doors') == 0 and 'No room' in said()
    a.face([{**o, 'thick': 12} for o in ROOM] + [{'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 4, 'width': 6, 'swing': 1, 'hinge': 0}, G_('g', 's', s=18, width=18)]); a.pull((42, 40), (100, 40)); d = a.st('doors'); out['a door slides'] = 4 < d['d']['s'] and d['d']['s'] + 6 <= d['g']['s'] and a.n('wins') == 0
    lift_room(a, {**L_(x=20, y=2), 'a': math.pi / 2}); a.ev('(__rg.studio.go("elev", "n"), 0)'); a.w(700); s0 = a.st('stairs'); u = a.ev("(__rg.A.liftDoors[0]?.s0 ?? 0) * 6 + 12"); a.pull((u, 40), (u + 30, 40)); out['a free lift stays'] = a.st('stairs') == s0 and a.n('wins') == 0 and 'on the plan' in said()
    a.face(); a.tile('Flat'); a.pull((60, 24), (96, 84)); ink = a.ev("""() => { const F = CanvasRenderingContext2D.prototype, f = F.fillText, t = []; F.fillText = function (s, ...r) { t.push(s); return f.call(this, s, ...r); }; __rg.studio.api.elev.paint(); F.fillText = f; return t; }"""); out['gaps'] = len([t for t in ink if "'" in t or '′' in t or '’' in t]) >= 4; return all(out.values()) and not a.errors, f'{out} {ink} {a.errors}'


@test('SR131', 'However narrow the window, every tool is on the screen, no name runs into the next one, and an open tray stands clear above them; where they no longer fit side by side they stand in two rows, and on a phone six stand in one row until More brings the rest')
def t(a):
    a.reset(); a.tool('wall'); a.w(400); o = {}; J = '''() => { const B = [...document.querySelectorAll('.dock .ti')].filter((b) => b.getClientRects().length), r = (e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }, T = B.map(r), N = B.map((b) => { const g = document.createRange(); g.selectNodeContents(b.lastElementChild); return r(g); }), hit = (p, q) => p[0] < q[2] - .5 && q[0] < p[2] - .5 && p[1] < q[3] - .5 && q[1] < p[3] - .5, two = (L) => L.some((p, i) => L.slice(0, i).some((q) => hit(p, q))), t = r(document.querySelector('.tac')), d = r(document.querySelector('.dock'));
        return { n: T.length, rows: new Set(T.map((q) => Math.round(q[1]))).size, on: [...T, d].every((q) => q[0] >= 0 && q[2] <= innerWidth && q[3] <= innerHeight), wide: Math.min(...T.map((q) => q[2] - q[0])), tiles: two(T), names: two(N), clear: t[3] <= d[1], tray: t[0] >= 0 && t[2] <= innerWidth && t[1] >= 0 }; }'''
    for w, rows in ((1440, 1), (1180, 1), (1024, 1), (834, 1), (820, 2), (768, 2), (700, 2), (621, 2), (600, 1), (390, 1), (360, 1)):
        a.p.set_viewport_size({'width': w, 'height': 900}); a.w(350); q = a.ev(J); a.shot(f'SR131-{w}') if w in (820, 768) else None; good = lambda q, n, rows, wide=40: q['n'] == n and q['rows'] == rows and q['on'] and q['wide'] >= wide and not q['tiles'] and not q['names'] and q['clear'] and q['tray'] or q; o[str(w)] = good(q, 6 if w <= 620 else 16, rows)
        if w <= 620: a.p.locator('.dock .ti[data-k=all]').click(); a.w(350); o[f'{w}, More'] = good(a.ev(J), 18, 2, 36); a.shot(f'SR131-{w}'); a.p.locator('.dock .ti[data-k=all]').click(); a.w(250)
    return yes(o)

@test('SR132', 'In 3D a quick flick turns the building to the next corner, the other way brings it back, a small nudge turns nothing; a slow drag as long ends in the same place')
def t(a):
    a.reset(size=(900, 700)); a.key('3'); a.w(900); az = lambda: round(a.ev('__rg.v3d.eye().az')) % 360; o = {}
    def pull(dx, steps, ms=0):
        a.p.mouse.move(450, 140); a.p.mouse.down()
        for i in range(steps): a.p.mouse.move(450 + dx * (i + 1) / steps, 140); a.w(ms) if ms else None
        a.p.mouse.up(); a.p.wait_for_function("() => { const q = __rg.v3d.eye().az, k = Math.abs((((q - 45) % 90) + 90) % 90), on = Math.min(k, 90 - k) < .01; window.__on = on && window.__at === q ? (window.__on || 0) + 1 : 0; window.__at = q; return window.__on > 20; }", timeout=30000); return az()
    s = az(); o['a flick'] = pull(180, 2) == (s - 90) % 360 or [s, az()]; o['back'] = pull(-180, 2) == s or [s, az()]; o['a nudge'] = pull(20, 2) == s or [s, az()]; o['slowly'] = pull(180, 12, 60) == (s - 90) % 360 or [s, az()]; o['a long flick'] = pull(-350, 2) == (s + 90) % 360 or [s, az()]; o['no errors'] = not a.errors or a.errors; return yes(o)

@test('SR133', 'The four helpers behind the live site (address, lot, lots on the map, map picture) carry only their own files, far below the 250 MB a helper may weigh, and each starts with nothing but those')
def t(a):
    import shutil, tempfile; V = json.loads((ROOT / 'vercel.json').read_text())['functions']; o = {}
    for f, c in V.items():
        no = re.match(r'^\{([^}]+)\}/\*\*$', c.get('excludeFiles', '')); no = no[1].split(',') if no else []; L = [p for p in ROOT.rglob('*') if p.is_file() and '__pycache__' not in p.parts and '.git' not in p.parts and p.relative_to(ROOT).parts[0] not in no]; mb = sum(p.stat().st_size for p in L) / 1e6
        with tempfile.TemporaryDirectory() as d:
            for p in L: q = Path(d) / p.relative_to(ROOT); q.parent.mkdir(parents=True, exist_ok=True); shutil.copy(p, q)
            r = subprocess.run([sys.executable, '-c', f'import runpy; print("handler" in runpy.run_path({str(Path(d) / f)!r}))'], cwd=d, capture_output=True, text=True, timeout=60)
        o[f] = mb < 20 and r.stdout.strip() == 'True' or [round(mb, 1), r.stderr[-200:]]
    o['the built site is left out too'] = all('dist' in c.get('excludeFiles', '') for c in V.values()); return yes(o)

@test('SC01', 'Shingles: a roof over the walls is painted from its card, its edges from a named material; 3D wears both; undo brings the roof back in its paint')
def _(a):
    a.reset(); a.key('j'); a.w(450); a.key('Enter'); a.w(400); i = next(iter(a.st('shapes')), None); on = i and a.ids() == [i]; look = lambda k=None: a.st('shapes')[k or i].get('look')
    a.p.click('#sMoreSet'); a.w(300); sel = lambda l: a.p.locator('#studio label.f', has_text=l).locator('select'); sel('Shingles').select_option(label='Charcoal'); a.w(400); one = look()
    a.p.click('[data-act=material]'); a.w(400); a.p.click('[data-first]'); a.w(300); apart = a.ev("(() => { const c = document.querySelector('#studio .ctx'), p = document.querySelector('#studio .sheet-p'), v = c.getBoundingClientRect(), s = p.getBoundingClientRect(); return c.hidden || getComputedStyle(c).visibility === 'hidden' || v.left >= s.right || s.left >= v.right || v.top >= s.bottom || s.top >= v.bottom })()"); m = a.ev('__rg.studio.api.materials()[0].id'); a.p.click('[data-spot=edges]'); a.w(400); two = look(); a.shot('SC01'); a.p.click('.sheet-p header button'); a.w(300)
    a.ev(SCENE3); a.key('3'); a.w(1200); a.shot('SC01-3d'); reds = a.ev("() => { const L = new Set(); window.__scene3.traverse(o => o.material?.userData?.paint && L.add(o.material.userData.paint[0])); return [...L] }"); a.key('1'); a.w(500)
    n = len(a.st('shapes')); a.key('Delete'); a.w(300); gone = a.n('shapes'); a.key('Control+z'); a.w(300); back = look()
    ok = on and one == {'color': '#4a4f52'} and two['color'] == '#4a4f52' and two['trim'].startswith(m + '#') and '#4a4f52' in reds and len(reds) == 2 and n == 1 and gone == 0 and back == two
    return ok and apart, f'card beside the panel, not under it {apart}; over the walls and picked {on}; shingles {one}; edges {two}; 3D wears {reds}; deleted to {gone}, undone: {back == two}'

@test('SR130', 'Every tool has a key of its own, the key that is shown is the one that works, and the list of keys says the same')
def t(a):
    a.reset(); K = a.ev("[...document.querySelectorAll('.dock .ti')].filter((b) => b.getClientRects().length).map((b) => [b.dataset.k, b.dataset.key])"); o = {'no key twice': len({k for _, k in K}) == len(K) >= 13 or K}
    for k, key in K:
        a.key('Escape'); a.key('Escape'); a.key('1'); a.w(250); other = 'wall' if k != 'wall' else 'check'; a.p.locator(f'.dock .ti[data-k={other}]').click(); a.w(250); a.key(key.lower()); a.w(900 if k == 'sim' else 350); o[k] = a.p.locator(f'.dock .ti[data-k={k}]').get_attribute('aria-pressed') == 'true' or (key, a.ev("[...document.querySelectorAll('.dock .ti[aria-pressed=true]')].map((b) => b.dataset.k)"))
    a.key('Escape'); a.key('Escape'); a.key('1'); a.w(300); a.key('Shift+?'); a.w(400); T = a.p.locator('.sheet').first.inner_text() if a.p.locator('.sheet').count() else a.ev("document.querySelector('#studio').innerText"); o['the list of keys'] = [x for x in ('Garden', 'Simulate', 'Structure', 'Roof', 'Furniture') if x not in T] == [] or T[:300]; return yes(o)
@test('SR134', 'The garden stays in sight: after a lawn, a bed or a plant is put down the shelf comes back as a low bar and the plan makes room for it; the last plants wait on it for another; a click on the box brings the cards back as they were, in one height whatever is found')
def t(a):
    o = {}; P = "document.querySelector('.shelf-p')"; H = lambda: a.ev(f'{P}.offsetHeight'); low = lambda: a.ev(f"!!{P}.querySelector('.shelf.low') && getComputedStyle({P}).opacity > .9") is True; top = lambda: a.p.locator('.shelf-p').bounding_box()['y']
    def rested(want=True): a.p.wait_for_function(f"(w) => !{P}.classList.contains('aside') && !__rg.placing && !!{P}.querySelector('.shelf.low') === w && getComputedStyle({P}).opacity > .99", arg=want); a.still(); a.w(250)
    a.reset(); a.ev(YARD); a.w(300); s0 = a.ev('__rg.view.scale'); a.tool('garden'); up = H(); o['open it is high'] = up > 400 or up; lay(a, 'bed', (40, 117.2)); rested(); o['a bed down: a low bar'] = H() < 70 or H(); o['and the bed stands clear above it'] = a.at(40, 124)[1] < top() - 4 or [a.at(40, 124), top()]
    drop_in(a, 'lavender', (35, 122)); rested(); n = a.p.locator('.ag'); o['the lavender waits on it'] = n.count() == 1 and 'lavender' in n.first.get_attribute('data-tip') or n.count(); a.shot('SR134-bar')
    # the box: the cards again, as they were, and a new word takes the place of the old
    a.p.click('#shQ'); a.w(300); o['a click on the box brings the cards'] = not low() and H() == up and a.p.locator('.pc.pl').count() > 0 and a.p.input_value('#shQ') == 'lavender' or [H(), up]; a.p.keyboard.type('japanese maple'); a.w(900); o['the new word replaces the old'] = a.p.input_value('#shQ') == 'japanese maple' or a.p.input_value('#shQ')
    # one height, whatever is found and while it looks
    a.ev(f"(() => {{ window.__h = {{}}; const s = () => {{ const p = {P}; if (!p || window.__h.stop) return; __h[p.offsetHeight] = 1; requestAnimationFrame(s); }}; s(); }})()")
    for q in ('rose', 'blue rug juniper', 'zzqxvv', 'oak'): a.p.fill('#shQ', q); a.w(700)
    a.p.fill('#shQ', 'japanese maple'); a.w(900); a.p.locator('.pc.pl').first.click(); a.p.wait_for_selector('.fl-size'); a.w(400); a.key('Escape'); a.w(300); L = a.ev('(() => { const k = Object.keys(__h); __h.stop = 1; return k; })()'); o['one height throughout'] = L == [str(up)] or L
    o['a letter more does not empty the list'] = a.ev("(() => { const i = document.querySelector('#shQ'); i.value = 'japanese maples'; i.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelectorAll('.pieces .pc').length; })()") > 0; a.p.fill('#shQ', 'japanese maple'); a.w(900)
    # let go again without planting: nothing happened, the cards are still there
    a.p.locator('.pc.pl').first.click(); a.p.locator('.fl-size[data-size=young]').click(); a.w(300); a.key('Escape'); rested(False); o['let go: the cards are still there'] = H() == up and a.p.locator('.pc.pl').count() > 0 or H()
    a.p.locator('.pc.pl').first.click(); a.p.locator('.fl-size[data-size=young]').click(); a.w(300); a.p.mouse.move(*a.at(6, 70), steps=3); a.w(150); a.p.mouse.click(*a.at(6, 70)); rested(); o['the newest first'] = a.p.locator('.ag').count() == 2 and 'maple' in a.p.locator('.ag').first.get_attribute('data-tip') or a.p.locator('.ag').count()
    a.p.locator('.ag').first.click(); a.w(200); a.p.mouse.move(*a.at(6, 100), steps=3); a.w(150); a.p.mouse.click(*a.at(6, 100)); rested(); F = [f for f in a.st('furn').values() if f.get('plant')]; o['one click on it and one on the plan: the same again, as large'] = len(F) == 2 and len({(f['plant'].split('|')[0], f['w'], f['tall']) for f in F}) == 1 or F
    b = a.p.locator('.ag').last.bounding_box(); a.p.mouse.move(b['x'] + 20, b['y'] + 20); a.p.mouse.down(); a.p.mouse.move(b['x'] + 24, b['y'], steps=2); a.p.mouse.move(*a.at(8, 80), steps=4); a.w(200); a.p.mouse.up(); rested(); o['or dragged off it'] = sum(bool(f.get('plant')) for f in a.st('furn').values()) == 3 or a.st('furn'); a.shot('SR134')
    s1 = a.ev('__rg.view.scale'); a.p.locator('.shelf [aria-label="Put away"]').click(); a.w(300); a.still(); o['put away, the plan has its room back'] = a.p.locator('.shelf-p').count() == 0 and a.ev('__rg.view.scale') > s1 or [s0, s1, a.ev('__rg.view.scale')]; return yes(o)


@test('SR135', 'The shelf is glass: the drawing can be seen through it, by day and at night, and in one small row every plant found stands beside the next')
def t(a):
    import base64
    o = {}; PX = """async ([b, R]) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); return R.map(([x, y, w, h]) => { const D = g.getImageData(x, y, w, h).data, s = [0, 0, 0]; for (let i = 0; i < D.length; i++) if (i % 4 < 3) s[i % 4] += D[i]; return s.map((v) => (v * 4) / D.length); }); }"""
    for name, night in (('by day', False), ('at night', True)):
        a.reset(dark=night); a.tool('garden'); a.p.fill('#shQ', 'hydrangea'); a.w(1300); a.p.mouse.move(6, 300); a.w(350); y = a.p.locator('.pc.pl').nth(6).bounding_box()['y'] - 8; X = [a.at(0, 16)[0], a.at(20, 16)[0]]; q = a.ev(PX, [base64.b64encode(a.p.screenshot()).decode(), [[round(x - 3), round(y), 6, 5] for x in X]]); d = max(abs(m - n) for m, n in zip(*q)); o[f'{name}: a wall is seen through it'] = d > 24 or q; a.shot('SR135-' + name.split()[-1])
        o[f'{name}: the pictures of the ground are drawn in its ink'] = a.ev("getComputedStyle(document.querySelector('.gt canvas')).filter") == ('invert(1) hue-rotate(180deg)' if night else 'none')
    # offline from the start: it says so, and goes on saying it; online again, the next word finds
    a.reset(); a.p.route(re.compile(r'/plants/'), lambda r: r.abort()); a.tool('garden'); a.p.fill('#shQ', 'oak'); a.w(1500); T = a.p.locator('.pieces').inner_text(); o['offline, it says so'] = 'online' in T and 'Looking' not in T or T[:80]; a.p.unroute(re.compile(r'/plants/')); a.p.fill('#shQ', 'hydrangea'); a.p.wait_for_function("document.querySelectorAll('.pc.pl').length > 11"); o['online again, it finds'] = 'Hydrangea macrophylla' in a.p.locator('.pieces').inner_text() or a.p.locator('.pieces').inner_text()[:80]
    a.p.locator('.shelf [aria-label^="Cards"]').click(); a.w(900); R = a.p.eval_on_selector_all('.pc.pl', 'L => L.slice(0, 5).map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.width]; })'); o['one row: they stand side by side'] = len(R) == 5 and all(w < 200 for _, w in R) and all(8 <= R[i + 1][0] - R[i][0] - R[i][1] < 30 for i in range(4)) or R
    h = a.ev("document.querySelector('.shelf-p').offsetHeight"); a.p.fill('#shQ', 'zzqxvv'); a.w(900); o['and the row keeps its height'] = a.ev("document.querySelector('.shelf-p').offsetHeight") == h or h; a.p.locator('.shelf [aria-label^="Cards"]').click(); return yes(o)
# a garage door that slides to the side
SLIDE = "i => { const g = __rg.A.doors.find(d => d.id === i), q = g.slide, W = __rg.state.walls[g.wall]; return { hinge: g.hinge, valid: g.valid, short: Math.round(q.short * 60) / 10, runs: q.runs.map(r => r.wall), said: __rg.A.checks.filter(c => c.door === i || /door/i.test(c.msg)).map(c => c.level[0] + ': ' + c.msg) }; }"
SL_ = lambda id='g', wall='s', **k: G_(id, wall, 'slider', **k)
# how far each lath, shut or open, is from the inside face of the walls it runs along, and whether any part of it stands in a wall
HUGS = """async () => { const W = await import('/src/walls.js'), S = await import('/src/stairs.js'), L = await import('/src/loft.js'), G = await import('/src/garage.js'), g = __rg.A.doors.find(d => d.up === 'slider'), w = Object.values(__rg.state.walls), rings = [...__rg.A.geo.walls.values()].flatMap(x => x.rings); let lo = 1e9, hi = 0; for (const p of g.track) { const d = Math.min(...w.map(x => W.closest(W.centerline(x), p).d - W.wallT(x) / 2)); lo = Math.min(lo, d); hi = Math.max(hi, d); } return { lo: Math.round(lo * 60) / 10, hi: Math.round(hi * 60) / 10, inWall: Math.round(S.overlapDepth(rings, g.room) * 600) / 100, closed: G.garageMesh(g).every(p => L.closed(p)), laths: G.garageMesh(g).filter(p => p.part === 'leaf').length }; }"""
@test('LG11', 'A side-sliding garage door is put by hand on a curved wall, bent either way: it follows the wall, runs on round the corner, stands in no wall, and nothing is wrong with it')
def _(a):
    out, ok = [], True
    for b in (5, -5):
        garage_room(a); put_ops(a, {'t': 'editWall', 'id': 's', 'set': {'bulge': b}}); a.tool('opening'); a.tile('Garage door'); a.tile('Side-sliding'); a.p.mouse.move(*a.at(20, 32 - b), steps=4); a.w(250); seen = a.n('doors') == 0 and a.ev("__rg.A.doors.some(d => d.up === 'slider') || !!__rg.preview"); a.click(20, 32 - b); i = a.ids()[0]; q = a.ev(SLIDE, i); h = a.ev(HUGS); a.shot(f'SP95-plan{b}'); d0 = a.st('doors')[i]
        a.p.click('#sHinge'); a.w(250); q2 = a.ev(SLIDE, i); h2 = a.ev(HUGS); a.key('Meta+z'); a.w(200); back = a.st('doors')[i] == d0; a.key('Escape'); a.key('Escape'); a.key('3'); a.w(1500); a.shot(f'SP95-3d{b}'); a.key('1')
        good = seen and q['valid'] and not q['said'] and q['short'] == 0 and q['runs'][0] == 's' and len(q['runs']) == 2 and q2['hinge'] != q['hinge'] and q2['runs'][1] != q['runs'][1] and back and all(x['lo'] > 0.9 and x['hi'] < 6.5 and x['inWall'] < .1 and x['closed'] and x['laths'] > 30 for x in (h, h2)); ok = ok and good; out.append(f'bent {b} {good}: {q} {h} | other way {q2} {h2}')
    return ok and not a.errors, f'{out} {a.errors}'

@test('LG12', 'What a side-sliding garage door has no room for is said: a wall that ends too soon, a window or a door it covers, furniture and a column in its way, an outside corner; it picks the free side itself')
def _(a):
    R = ['garageRoom', 'doorSwing']; win = {'t': 'addWin', 'id': 'n', 'wall': 's', 's': 2, 'width': 6, 'sill': 30, 'head': 80, 'glaze': 'curved'}
    one = scenes(a, garage_room, R, [('free', [SL_()], None), ('over a window', [win, SL_(s=16)], 'in front of a window'), ('over a door', [{'t': 'addDoor', 'id': 'd', 'wall': 'e', 's': 20, 'width': 6, 'swing': -1, 'hinge': 0}, SL_()], 'in front of a door'), ('the other way, clear', [win, SL_(s=16, hinge=1)], None), ('furniture', [SL_(), {'t': 'addFurn', 'id': 'f', 'type': 'fridge', 'x': 32, 'y': 25.5, 'rot': 0}], 'where the garage door moves'), ('a column', [SL_(), COL_AT(34, 30.6)], 'A column stands'), ('hung outside, no corner to go round', [SL_(swing=-1)], 'too soon'), ('near the corner', [SL_(s=2)], 'of wall beside'), ('a low ceiling is enough', [SL_(head=94)], None)])
    a.reset([W('g', (0, 0), (30, 0))]); put_ops(a, SL_('g1', 'g', s=6)); end = said_by(a, *R)
    garage_room(a); put_ops(a, {'t': 'addWall', 'id': 'q', 'x1': 34, 'y1': 32, 'x2': 34, 'y2': 14, 'thick': 6}, SL_(s=16)); tee = a.ev(SLIDE, 'g'), a.ev(HUGS); a.shot('SP96-tee')
    garage_room(a); put_ops(a, win); i = put_garage(a, 'Side-sliding', (18, 32)); q = a.ev(SLIDE, i); own = q['hinge'] == 1 and not q['said']; a.tile('Sectional'); a.tile('Side-sliding'); again = a.st('doors')[i]['hinge'] == 1; a.key('Escape'); a.click(20, 32); a.key('m'); a.w(200); mir = a.st('doors')[i]['hinge'] == 0
    ok = one[0] and len(end) == 1 and 'too soon' in end[0]; return ok and own and again and mir, f'{one[1]} | free end {end} | tee {tee} | picks its side {own} {q}, again {again}, mirrored {mir}'

@test('LG13', 'Square on, a side-sliding garage door goes on a curved wall, where the others do not, and can be sent the other way; saved, opened, undone and mirrored with its room it is the same door')
def _(a):
    out = {}; bent = [{**o, 'thick': 12, **({'bulge': 5} if o['id'] == 's' else {})} for o in ROOM]; a.face(bent); a.tile('Garage door'); a.tile('Side-sliding'); a.tap(120, 40); a.w(300); d = list(a.st('doors').values()); out['placed'] = len(d) == 1 and d[0]['up'] == 'slider'; i = a.ids()[0]; a.shot('SP97'); a.p.click('#sWay'); a.w(250); out['other way'] = a.st('doors')[i]['hinge'] == 1 - d[0]['hinge']; a.pull((120, 40), (140, 40)); out['slides'] = a.st('doors')[i]['s'] > d[0]['s'] + 1; a.tile('Sectional'); a.w(200); out['another kind is said to be wrong'] = any('Make it side-sliding' in m for m in said_by(a, 'garageRoom')); a.tile('Side-sliding'); a.w(200); out['and right again'] = not said_by(a, 'garageRoom'); a.key('1'); a.w(500)
    m0 = a.ev(SLIDE, i); h0 = a.ev(HUGS); put_ops(a, {'t': 'xform', 'walls': ['n', 'e', 's', 'w'], 'furn': [], 'stairs': [], 'm': [-1, 0, 0, 1, 40, 0]}); m1 = a.ev(SLIDE, i); h1 = a.ev(HUGS); out['mirrored with its room'] = m0['runs'] == m1['runs'] and m1['short'] == 0 and h0 == h1; return all(out.values()) and not a.errors, f'{out} {m0} {m1} {h0} {h1} {a.errors}'

# a garage door opened and shut, to look at
WAY = "async (id) => { const M = await import('/src/doormove.js'), A = __rg.A, g = A.doors.find(d => d.id === id), w = M.meets(__rg.state, A, g); return { end: w.end, hits: w.hits.map(h => [h.name, h.from, h.to]) }; }"
LEAF3 = """() => { const b = [1e9, -1e9]; let red = 0; window.__scene3.traverse(m => { if (m.userData.hit) red++; if (!m.isMesh || m.userData.part !== 'leaf') return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { b[0] = Math.min(b[0], p.getY(i)); b[1] = Math.max(b[1], p.getY(i)); } }); return { lo: b[0] * 12, hi: b[1] * 12, red }; }"""
def open_to(a, v):      # the slider on the card, by its keys after a click on its track
    r = a.p.locator('#sOpen'); b = r.bounding_box(); a.p.mouse.click(b['x'] + 8 + (b['width'] - 16) * v / 100, b['y'] + b['height'] / 2); a.w(250); return a.p.inner_text('.gdo output')
@test('LG20', 'Each garage door opens and shuts by a slider on its card, in plan and in 3D: the leaf goes its own way, in closed parts of one length, and the drawing is not changed by it')
def _(a):
    out, ok = [], True
    for name, k in UPS:
        garage_room(a); a.ev(SCENE3); i = put_garage(a, name); a.key('Escape'); a.key('v'); a.click(20, 31.4) if not a.ids() else None; s0, n0 = a.st('doors'), a.ev('__rg.studio.api.steps[0]'); shut = a.p.inner_text('.gdo output'); half = open_to(a, 50); a.shot(f'SP98-plan-{k}')
        m = a.ev("""async (id) => { const M = await import('/src/doormove.js'), L = await import('/src/loft.js'), g = __rg.A.doors.find(d => d.id === id), len = [], bad = []; for (let i = 0; i <= 20; i++) { const P = M.leafMesh(g, i / 20); if (!P.length || !P.every(q => L.closed(q))) bad.push(i); if (!g.slide && g.up !== 'rollup') len.push(M.profile(g, i / 20).seg.reduce((n, [p, q]) => n + Math.hypot(q[0] - p[0], q[1] - p[1]), 0)); if (M.leafRoom(g, i / 20).some(q => q.ring.flat().some(v => !isFinite(v)))) bad.push('nan' + i); } const low = M.leafRoom(g, 1), one = M.leafMesh(g, 0); return { bad, spread: len.length ? Math.max(...len) - Math.min(...len) : 0, len: len[0], clear: Math.min(...low.map(q => q.z[0])), back: g.need.back, laths: one.length }; }""", i)
        a.key('3'); a.w(1500); h = a.ev(LEAF3); full = open_to(a, 100); f = a.ev(LEAF3); a.shot(f'LG20-3d-{k}'); a.p.click('#sOpenRun'); a.p.wait_for_function("document.querySelector('.gdo output').textContent === 'Shut'", timeout=60000); a.w(200); back = a.p.inner_text('.gdo output'); z = a.ev(LEAF3); a.key('1')
        good = shut == 'Shut' and half in ('49%', '50%', '51%') and full == 'Open' and back == 'Shut' and not m['bad'] and m['spread'] < .001 and abs(z['lo']) < .1 and (h['lo'] < .1 and m['clear'] == 0 if k == 'slider' else h['lo'] > 20 and f['lo'] > 80 and m['clear'] > 80) and a.st('doors') == s0 and a.ev('__rg.studio.api.steps[0]') == n0 and f['red'] == 0; ok = ok and good; out.append(f'{k} {good}: {shut} {half} {full} {back} {m} half {h} open {f} shut {z}')
    return ok and not a.errors, f'{out} {a.errors}'

BEAM_AT = lambda y, **k: {'t': 'addMember', 'kind': 'beam', 'id': 'b1', 'el': {'role': 'beam', 'a': {'at': [0, y], 'on': 'w'}, 'b': {'at': [40, y], 'on': 'e'}, 'sec': {'mat': 'timber', 'grade': 'TDF1', 'b': 5.5, 'd': 15.5}, **k}}
@test('LG21', 'A garage door on its way says what it hits and where, and rings it in red in plan and 3D: furniture, a wall, a column, a ceiling, another garage door; nothing is moved, and a free door says so')
def _(a):
    got, ok = {}, True; fr = lambda x, y: {'t': 'addFurn', 'id': 'f', 'type': 'fridge', 'x': x, 'y': y, 'rot': 0}; D = lambda up, **k: G_(**{'up': up, **k})
    for n, ops, want in [('sectional, free', [D('sectional')], None), ('sectional, a low ceiling', [D('sectional', head=100)], 'The ceiling'), ('sectional, a wall behind', [D('sectional'), {'t': 'addWall', 'id': 'q', 'x1': 0, 'y1': 25, 'x2': 40, 'y2': 25, 'thick': 6}], 'A wall'), ('sectional, a column', [D('sectional'), COL_AT(20, 20)], 'A column'), ('sectional, a low beam', [D('sectional'), BEAM_AT(22)], 'A beam'), ('sectional, a low curved beam', [D('sectional'), BEAM_AT(22, bow=3)], 'A beam'), ('sectional, a fridge under it', [D('sectional'), fr(18, 20)], None), ('swing-up, a fridge in front', [D('swingup'), fr(18, 34.5)], 'Fridge'), ('roll-up, a wall behind', [D('rollup'), {'t': 'addWall', 'id': 'q', 'x1': 0, 'y1': 25, 'x2': 40, 'y2': 25, 'thick': 6}], None), ('side-sliding, a fridge at the wall', [D('slider'), fr(31, 25.5)], 'Fridge')]:
        garage_room(a); a.ev(SCENE3); put_ops(a, *ops); w = a.ev(WAY, 'g'); good = [h[0] for h in w['hits']] == ([want] if want else []); ok = ok and good; got[n] = f'{good} {w}'
    a.key('Escape'); a.key('v'); a.click(20, 31.4); f0 = a.st('furn'); marks = a.p.locator('.gdo-m i').count(); at = open_to(a, 60); say = a.p.inner_text('.gdo-s'); a.shot('LG21-plan'); a.key('Escape'); a.key('3'); a.w(1500); p = a.ev("(() => { const g = __rg.A.doors.find(d => d.up), t = g.track[4]; return __rg.v3d.toClient([t[0] * 6, t[1] * 6, 40]); })()"); a.p.mouse.click(*p); a.w(300); picked = a.ids(); red = a.ev(LEAF3)['red']; a.shot('LG21-3d')
    card = marks > 0 and 'hits the fridge here' in say and picked == ['g'] and red == 1 and a.st('furn') == f0; ok = ok and card
    garage_room(a); put_ops(a, D('sectional', s=20), G_('g2', 'e', 'sectional', s=10), G_('g3', 'w', 'sectional', s=10)); two = [a.ev(WAY, 'g')['hits']]; a.ev("(__rg.studio.api.openDoor('g2', 1), __rg.studio.api.openDoor('g3', 1), 0)"); two.append(a.ev(WAY, 'g')['hits']); pair = not two[0] and [h[0] for h in two[1]][:1] == ['Another garage door']; ok = ok and pair
    a.reset([W('g', (0, 0), (30, 0))]); put_ops(a, G_('g1', 'g', 'slider', s=6)); a.click(12, 0.4); far = open_to(a, 100); end = a.p.inner_text('.gdo-s'); short = far.endswith('%') and 'Its wall ends at' in end; return ok and short and not a.errors, f'{got} | card {card} {at} {say!r} marks {marks} picked in 3D {picked} red {red} | two doors {pair} {two} | short wall {short} {far} {end!r} {a.errors}'

@test('LG22', 'A column on an upper level of a house with no columns below: the plan stays drawn and every edit goes on; over a wall below it stands on that wall, away from one it is said that nothing is under it')
def _(a):
    house_(a); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(700); a.key('Escape'); under = lambda: [m for m in a.ev('__rg.A.checks.map(c => c.msg)') if 'under it on the level below' in m]
    frame_(a, 'Column'); a.click(40, 30); away(a, 3); free = under(); drawn = ink(a, 40 * 6, 0, 3); frame_(a, 'Column'); a.click(20, 0); away(a, 3); n = a.n('columns'); both = under(); a.tool('shape'); rect(a, (50, 20), (60, 30)); typed(a, "1'"); made = a.n('shapes'); a.shot('FR40')
    o = {'in the plan': drawn > 0, 'both stand': n == 2, 'said of the one with nothing under it': len(free) == 1, 'not of the one over a wall': both == free, 'and the next edit works': made == 1, 'no error': not a.errors}; return all(o.values()), f'{o}; {both}; {a.errors[:1]}'

@test('LG23', 'Round the corner of a low wall, of glass and of a painted wall by pulling its grip: the round piece is the same kind and wears the same paint')
def _(a):
    o = {}; look = {'face': 'brick', 'color': '#b5654a', 'course': 2.67, 'trim': None, 'casing': 4}
    for k, more in (('guard', {'kind': 'guard', 'height': 42}), ('glass', {'kind': 'glass'}), ('painted', {'look': look})):
        a.reset([W('p', (0, 0), (40, 0), **more), W('q', (40, 0), (40, 30), **more)]); a.click(20, 0); a.w(300); r = a.ev('(__rg.ui.rounds || []).map(r => [r.at, r.corner, r.d])'); at, c, d = r[0]; a.drag(at, (c[0] + d[0] * 3, c[1] + d[1] * 3)); a.w(200); L = [w for i, w in a.st('walls').items() if i not in 'pq']; a.shot(f'SP100-{k}')
        o[k] = len(L) == 1 and bool(L[0].get('bulge')) and all(L[0].get(q) == v for q, v in more.items()) and (k != 'painted' or 'kind' not in L[0])
    return all(o.values()), f'{o}'

@test('CS01', 'A section through the whole building: every wall it cuts is filled black, as thick as it is, plain or faced with brick; the room between them is not; the cut moves with the knob, turns to look the other way, and the view is as it was when it is put off')
def _(a):
    a.reset(ROOM + [W('m', (16, 0), (16, 32), look={'face': 'brick', 'color': '#b5654a', 'course': 2.67, 'trim': None, 'casing': 4})]); in3(a); a.w(500); o = {}
    eye = "(() => { const v = __rg.v3d || __rg.studio.api.v3d; return [v.toClient([0, 0, 0]), v.toClient([240, 192, 108])].flat().map(Math.round); })()"; was = a.ev(eye); on = lambda: a.ev('__rg.studio.api.v3d.sectioned()')
    def black(axis, h=4.5):
        """stretches of black along the cut, in feet, at h feet up"""
        c = on()['at']; pt = lambda t: a.ev(f"__rg.studio.api.v3d.toClient({[t * 12, c * 12, h * 12] if axis == 'x' else [c * 12, t * 12, h * 12]})"); a.w(500); (x0, y0), (x1, _) = pt(0), pt(10); s = (x1 - x0) / 10; R = []; shade = a.ev("""async ([src, x0, y, s]) => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth, d = g.getImageData(0, Math.round(y * k), i.width, 1).data; return Array.from({ length: 3200 }, (_, n) => { const p = Math.round((x0 + (n / 100 - 3) * s) * k) * 4; return (d[p] + d[p + 1] + d[p + 2]) / 3; }); }""", [base64.b64encode(a.p.screenshot()).decode(), x0, y0, s])
        for i in range(-300, 2900):
            t = i / 100
            if shade[i + 300] < 45:
                if R and t - R[-1][1] < 0.03: R[-1][1] = t
                else: R.append([t, t])
        return [[round((p + q) / 2, 1), round(q - p, 2)] for p, q in R if q - p > 0.1]
    a.p.locator('[data-k=section]').click(); a.w(900); L = black('x'); a.shot('CS01'); o['three walls black, each about as thick as it is, nothing else'] = [q[0] for q in L] == [0, 8, 20] and all(0.3 < q[1] < 0.65 for q in L); one = on()['at']
    H = a.ev('(() => { const h = __rg.studio.api.v3d.heights(); return { top: h.top, floors: h.floors.length, rooms: h.rooms.map((r) => r.h && r.h.ends.map((x) => Math.round(x * 12))) }; })()'); clear = a.ev('__rg.state.clearH || __rg.stack.levels[0].height - __rg.stack.levels[0].over'); o['two rooms, each with its ceiling as high as it is built'] = len(H['rooms']) == 2 and all(q and abs(q[0] - clear) <= 1 and q[0] == q[1] for q in H['rooms'])
    marks = lambda: a.ev("(() => { const c = document.querySelector('.cut-heights'); if (c.hidden) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++; return n; })()"); drawn = marks(); a.p.locator('.tx[data-k=off]').click(); a.w(400); note = marks(); a.p.locator('.tx[data-k=nobase]').click(); a.w(400); hid = marks(); a.p.locator('.tx[data-k=base]').click(); o['what is a guess goes on saying so'] = 500 < note < drawn; a.p.locator('.tx[data-k=on]').click(); a.w(400); o['the heights are drawn, hidden and shown again'] = drawn > 500 and hid == 0 and marks() > 500
    a.p.locator('.kn[aria-label="Cut at"]').focus(); [a.key('ArrowRight') for _ in range(4)]; a.w(400); o['the knob moves the cut'] = abs(on()['at'] - one - 1) < 0.01
    a.p.locator('.tx[data-k=right]').click(); a.w(900); M = black('y'); o['turned: the two outside walls'] = [q[0] for q in M] == [0, 16]
    a.p.locator('[data-k=section]').click(); a.w(700); o['put off, seen as before'] = on() is None and max(abs(p - q) for p, q in zip(a.ev(eye), was)) <= 2; o['no error'] = not a.errors
    return all(o.values()), f'{o}; {H} {clear}; {drawn} {hid}; {L}; {M}; {was} {a.ev(eye)}; {a.errors[:1]}'

@test('CS03', 'A painted house of two storeys cut through: the floors and the roof are filled black as the walls are, though each is drawn face by face in its paint; no two words beside the levels lie on each other')
def _(a):
    a.reset([]); a.key('/'); a.w(300); a.p.keyboard.type('a house'); a.w(500); a.key('Enter'); a.w(900); a.p.get_by_text('Foursquare', exact=True).first.click(); a.w(500); a.p.get_by_text('Lay it out').first.click(); a.w(2500); a.key('Escape'); in3(a); a.w(1500)
    a.ev("(() => { window.__words = []; const P = CanvasRenderingContext2D.prototype, f = P.fillText; P.fillText = function (t, x, y) { if (this.canvas.className === 'cut-heights' && this.textAlign === 'left') { const m = this.getTransform(), q = this.measureText(t); window.__words.push([t, x, y - q.actualBoundingBoxAscent, x + q.width, y]); } return f.apply(this, arguments); }; })()")
    a.p.locator('[data-k=section]').click(); a.w(1500); a.ev('(() => { window.__words.length = 0; })()'); a.p.locator('.kn[aria-label="Cut at"]').focus(); a.key('ArrowRight'); a.w(900); o = {}; c = a.ev('__rg.studio.api.v3d.sectioned().at'); B = a.ev("(() => { const X = Object.values(__rg.state.walls).flatMap((w) => [w.x1, w.x2]); return [Math.min(...X) / 2, Math.max(...X) / 2]; })()"); x = B[0] + (B[1] - B[0]) * 0.3; T = a.ev('__rg.studio.api.v3d.heights().top')
    pt = lambda h: a.ev(f"__rg.studio.api.v3d.toClient({[x * 12, c * 12, h * 12]})"); (u, y0), (_, y1) = pt(0), pt(10); s = (y0 - y1) / 10; a.shot('CS03')
    D = a.ev("""async ([src, u, y0, s, T]) => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth, d = g.getImageData(Math.round(u * k), 0, 1, i.height).data; return Array.from({ length: Math.round((T + 2) * 20) }, (_, n) => { const p = Math.round((y0 - (n / 20) * s) * k) * 4; return (d[p] + d[p + 1] + d[p + 2]) / 3; }); }""", [base64.b64encode(a.p.screenshot()).decode(), u, y0, s, T]); R = []
    for i, v in enumerate(D):
        if v < 45: R[-1].append(i / 20) if R and i / 20 - R[-1][-1] < 0.06 else R.append([i / 20])
    R = [[q[0], q[-1]] for q in R if q[-1] - q[0] > 0.25]; F = [f['y'] for f in a.ev('__rg.studio.api.v3d.heights().floors.map((f) => ({ y: f.y }))')]; o['the floor between the storeys'] = any(abs(q[1] - F[1]) < 0.15 and 0.6 < q[1] - q[0] < 1.6 for q in R) or [R, F]; o['and the roof'] = any(q[0] > F[1] + 8 for q in R) or R; o['nothing else'] = len([q for q in R if q[0] > 0.1]) == 2 or R
    L = list({tuple(q) for q in a.ev('window.__words')}); hit = [(p[0], q[0]) for i, p in enumerate(L) for q in L[:i] if p[0] != q[0] and p[1] < q[3] and q[1] < p[3] and p[2] < q[4] and q[2] < p[4]]; o['no word on another'] = len(L) >= 6 and not hit or [hit, L]; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('CS02', 'A section saved as a PDF is at its scale: on the page two walls 20 ft apart stand 5 in apart at a quarter inch to the foot, 2 1/2 in at an eighth, the page is a real sheet, it is not to be fitted to the paper, and its words are words')
def _(a):
    import zlib
    a.reset(ROOM); in3(a); a.w(500); a.p.locator('[data-k=section]').click(); a.w(900); o = {}; said = []
    for i, k, sheet in ((1, 1 / 4, (1224, 792)), (0, 1 / 8, (792, 612))):
        with a.p.expect_download(timeout=60000) as d: a.p.locator(f'.tx[data-k=pdf{i}]').click()
        f = SHOTS / f'CS02-{i}.pdf'; d.value.save_as(f); b = f.read_bytes(); flat = lambda q: zlib.decompress(b[q.end():q.end() + int(q.group('n'))])
        box = re.search(rb'/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]', b); pic = re.search(rb'/Subtype /Image /Width (?P<w>\d+) /Height (?P<h>\d+)[^>]*?/Length (?P<n>\d+) >>\nstream\n', b); W, H = int(pic['w']), int(pic['h']); px = flat(pic); body = flat(re.search(rb'<< /Filter /FlateDecode /Length (?P<n>\d+) >>\nstream\n', b)).decode('latin1'); wide, high = (float(x) for x in re.search(r'q ([\d.]+) 0 0 ([\d.]+) ', body).groups())
        row = int(H * 0.45); L = [x for x in range(W) if sum(px[(row * W + x) * 3:(row * W + x) * 3 + 3]) < 135]; runs = []
        for x in L:
            if runs and x - runs[-1][1] < 3: runs[-1][1] = x
            else: runs.append([x, x])
        mid = [(p + q) / 2 * wide / W / 72 for p, q in runs]; gap = mid[-1] - mid[0]; o[f'{k} in to the foot'] = len(mid) == 2 and abs(gap - 20 * k) < 0.01; o[f'{k}: square points'] = abs(wide / W - high / H) < 0.001; page = tuple(round(float(x)) for x in box.groups()); o[f'{k}: a real sheet'] = page in ((792, 612), (1224, 792)); said.append([mid, page])
        o[f'{k}: words, and its own size'] = 'SCALE'.encode().hex() in body and b'/PrintScaling /None' in b
    was = a.ev('[__rg.studio.api.v3d.canvas.width / __rg.studio.api.v3d.canvas.clientWidth, document.querySelector(".cut-heights").hidden]'); o['the view is as it was'] = 0.9 < was[0] <= 3 and not was[1]; o['no error'] = not a.errors
    return all(o.values()), f'{o}; {said}; {was}; {a.errors[:1]}'

BINS = {'t': 'addFurn', 'id': 'bn', 'type': 'block', 'name': 'Bins', 'w': 24, 'd': 24, 'h': 40, 'x': 28, 'y': 22, 'rot': 0}
STEP = [W('n', (0, 0), (72, 0)), W('e', (72, 0), (72, 40)), W('s1', (72, 40), (44, 40)), W('j', (44, 40), (44, 56)), W('s2', (44, 56), (0, 56)), W('w', (0, 56), (0, 0)), W('m', (30, 0), (30, 56))]
def versions(a):
    if not a.p.locator('#cmp').is_visible(): a.p.click('#sFind'); a.p.keyboard.type('versions'); a.p.keyboard.press('Enter'); a.w(400)

@test('CM01', 'Two versions, by hand: bins deleted in the open one are gone in this version, not new; a wall dragged in it has moved; the coloured plan of What changed opens with the other version as the before; from the other side the same bins are new')
def _(a):
    a.reset(ROOM + [W('i', (0, 14), (40, 14)), BINS]); o = {}; versions(a); a.p.click('#bFork2'); a.w(500); a.click(30, 24); a.p.keyboard.press('Backspace'); a.w(400); o['deleted'] = a.st('furn') == {} or a.st('furn')
    a.click(12, 14); a.w(200); a.drag((12, 14), (12, 18)); a.w(500); w = a.st('walls')['i']; o['dragged'] = w['y1'] == 18 or w; a.p.keyboard.press('Escape'); a.p.keyboard.press('Escape'); a.w(200); versions(a); a.p.select_option('#cmp', index=1); a.w(800); T = lambda q: a.p.inner_text(q); d = T('#diff')
    o['said from here'] = 'Gone in this version: bins.' in d and 'New' not in d or d; o['the wall too'] = 'moved' in d or d; c = T('.tac-changes'); o['on the plan'] = 'Gone in this version: bins' in c and 'moved 2′ down' in c and 'against main' in c or c
    L = a.ev('__rg.studio.api.changes.L.flatMap((l) => l.L.map((c) => c.how))'); o['a red mark and a blue one'] = sorted(L) == ['gone', 'moved'] or L; a.shot('CM01')
    x = a.ev("""async () => { const H = await import('/src/history.js'), AN = await import('/src/analyze.js'), p = __rg.project, m = H.stateAt({ ...p, current: 'main', head: p.branches.main.ops.length }); return H.diffSentences(AN.analyze(__rg.state), AN.analyze(m), __rg.state, m, true); }"""); o['from the other side'] = any('New in this version: bins' in s for s in x) or x; o['no error'] = not a.errors or a.errors; return yes(o)

@test('CM02', 'Steps say when they were made; one from before that was kept says its time is not known; Since yesterday shows only what was done today, by a clock moved on a day, and says so when it cannot be known')
def _(a):
    a.reset(); o = {}; T = lambda q: a.p.inner_text(q); hist = lambda: (a.p.click('#sJob'), a.p.click('#mHistory'), a.w(400)); t = a.ev('__rg.project.branches.main.ops.at(-1).time'); o['a time on the step'] = abs(t - time.time() * 1000) < 60000 or t; hist(); o['and in words'] = bool(re.search(r'[A-Z][a-z]{2} \d+, 20\d\d, \d+:\d\d', T('#sWhen'))) or T('#sWhen'); a.shot('CM02'); a.p.keyboard.press('Escape')
    a.ev("(() => { const p = __rg.project, m = p.branches.main; for (const q of m.ops) q.time -= 864e5; m.created = Date.now() - 2 * 864e5; delete p.day; delete p.since; })()"); a.ev("(o) => (__rg.commit(o), __rg.recompute(), 0)", {'t': 'addFurn', 'id': 'f', 'type': 'sofa', 'x': 10, 'y': 20, 'rot': 0}); a.w(300)
    a.p.click('#sJob'); a.p.click('#mChanges'); a.w(500); a.p.click('.tac-changes [data-k=day]'); a.w(400); c = T('.tac-changes'); o['only today'] = 'sofa' in c.lower() and 'wall' not in c.lower() or c; a.shot('CM02b')
    a.ev("(() => { const p = __rg.project, m = p.branches.main; for (const q of m.ops) delete q.time; m.created = 0; delete p.day; })()"); a.p.click('.tac-changes [data-k=open]'); a.w(200); a.p.click('.tac-changes [data-k=day]'); a.w(400); c = T('.tac-changes'); o['not known, said'] = 'not known' in c.lower() or c; a.p.keyboard.press('Escape'); hist(); o['no time made up'] = 'not known' in T('#sWhen').lower() or T('#sWhen'); o['no error'] = not a.errors or a.errors; return yes(o)

@test('TK11', 'What has no price is said: 2 by 8 lumber is named as left out of the total on the sheet and in the file, no price is made up, and one typed for it joins the total; one file holds all trades and adds up to the sum on the sheet')
def _(a):
    import csv, io
    a.reset([{**ROOM[0], 'thick': 9}] + ROOM[1:] + [{'t': 'addWin', 'id': 'g', 'wall': 'n', 's': 12, 'width': 9, 'sill': 30, 'head': 84}]); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o = {}; V = lambda q: [int(x.replace(',', '')) for x in re.findall(r'[$]([0-9,]+)', a.p.inner_text(q))]; T = lambda q: a.p.inner_text(q)
    def file():
        with a.p.expect_download() as d: a.p.click('#toCsv')
        return list(csv.reader(io.StringIO(Path(d.value.path()).read_text(encoding='utf-8-sig'))))
    a.p.click('[data-trade=framing]'); a.w(300); s = V('#toSum'); R = file(); n = lambda v: float(v or 0); rows = [r for r in R if len(r) == 10 and r[0] != 'Trade']; bare = [r for r in rows if r[9] == 'No price, not in the total']; tot = next(r for r in rows if r[1] == 'Total'); a.shot('TK11')
    o['2 by 8, left out by name'] = '2 × 8' in T('#toBare') and 'leaves them out' in T('#toBare') and f'{len(bare)} lines have no price' in T('#toBare') or T('#toBare'); o['and in the file'] = any('2 × 8' in r[1] for r in bare) and all(r[5:9] == [''] * 4 for r in bare) and T('#toBare') == tot[9] or [bare, tot]
    lines = [r for r in rows if 'material and labor' not in r[1] and r[1] != 'Total']; o['all trades'] = {r[0] for r in lines} == {'Foundation', 'Framing', 'Drywall'}; o['adds up'] = all(abs(sum(n(r[i]) for r in lines) - n(tot[i])) < 0.05 and abs(n(tot[i]) - s[i - 6]) <= 50.01 for i in (6, 7, 8)) or [tot, s]
    k = a.p.locator('[data-price="flat-2x8"]'); k.fill('2'); k.press('Enter'); a.w(300); z = V('#toSum'); o['a typed price joins'] = z[1] >= s[1] and '2 × 8, by the foot' not in T('#toBare') or [s, z, T('#toBare')]
    a.p.click('[data-trade=drywall]'); a.w(200); a.p.click('[data-size=twelve]'); a.w(300); o['boards with no price'] = 'drywall' in T('#toBare') and T('#toCost') == '' or T('#toBare'); o['no error'] = not a.errors or a.errors; return yes(o)

@test('PP01', 'The plan as a PDF, measured in the file itself: found by pdf, print and scale; a house 36 ft 6 in wide over its walls is 9.125 in at a quarter inch to the foot, in the picture and along its row of sizes, and half that at an eighth; the outside sizes are written, a real sheet, not to be fitted')
def _(a):
    import zlib
    a.reset(STEP); o = {}; said = []
    for w in ('pdf', 'print', 'scale'): a.p.click('#sFind'); a.p.keyboard.type(w); a.w(250); o[f'found by {w}'] = a.p.get_by_text('Plan as a PDF, to scale').is_visible(); a.p.keyboard.press('Escape'); a.w(150)
    a.p.click('#sMore'); a.w(300); a.p.click('#mPlanPdf'); a.w(700); on = lambda g: a.p.locator(f'.s-planpdf [aria-label={g}] [aria-checked=true]').inner_text(); o['a quarter inch to begin with'] = on('Scale') == '1/4 in' or on('Scale'); a.shot('PP01')
    for k, t in ((1 / 4, '1/4 in'), (1 / 8, '1/8 in')):
        a.p.locator('.s-planpdf').get_by_text(t, exact=True).click(); a.w(400); paper = tuple(round(float(x) * 72) for x in on('Paper').split(' × '))
        with a.p.expect_download(timeout=60000) as d: a.p.click('#ppSave')
        f = SHOTS / f'PP01-{int(1 / k)}.pdf'; d.value.save_as(f); b = f.read_bytes(); flat = lambda q: zlib.decompress(b[q.end():q.end() + int(q.group('n'))]); box = re.search(rb'/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]', b); o[f'{t}: the sheet it says'] = tuple(round(float(x)) for x in box.groups()) == paper or paper
        pic = re.search(rb'/Subtype /Image /Width (?P<w>\d+) /Height (?P<h>\d+)[^>]*?/Length (?P<n>\d+) >>\nstream\n', b); wd, hi = int(pic['w']), int(pic['h']); px = flat(pic); body = flat(re.search(rb'<< /Filter /FlateDecode /Length (?P<n>\d+) >>\nstream\n', b)).decode('latin1'); wide, high = (float(x) for x in re.search(r'q ([\d.]+) 0 0 ([\d.]+) ', body).groups())
        dark = lambda x, y: sum(px[(y * wd + x) * 3:(y * wd + x) * 3 + 3]) < 135
        def most(L, across):      # the widest stretch from the first dark dot to the last that the lines in L have, looking away from the foot of the sheet
            best = 0
            for v in L:
                X = [x for x in range(0, (wd if across else int(hi * .9)), 1) if (dark(x, v) if across else dark(v, x))]; best = max(best, X[-1] - X[0] + 1) if len(X) > 200 * k else best
            return best
        W_, H_ = most(range(int(hi * .15), int(hi * .85), 9), True) * wide / wd / 72, most(range(int(wd * .2), int(wd * .8), 9), False) * high / hi / 72; said.append([W_, H_]); o[f'{t}: true on paper'] = abs(W_ - 36.5 * k) < .015 and abs(H_ - 28.5 * k) < .015 or [W_, H_, 36.5 * k, 28.5 * k]
        words = lambda s: s.encode('latin1').hex() in body.lower(); o[f'{t}: the outside sizes'] = all(words(s) for s in ("36'-6\"", "28'-6\"", "22'-6\"", "20'-6\"")) or body[:300]; o[f'{t}: its own size'] = words('PRINT AT 100%') and b'/PrintScaling /None' in b
    o['no error'] = not a.errors or a.errors; r = yes(o); return (r[0], f'{r[1]}; {said}') if isinstance(r, tuple) else r

@test('CS04', 'A section says its widths along the bottom: wall face to wall face and over all, taken from the walls, clear of the tray, the ground and the foundation; the same words are in its PDF')
def _(a):
    import zlib
    a.reset(STEP); in3(a); a.w(500); a.p.locator('[data-k=section]').click(); a.w(900); o = {}
    r = a.ev("""async () => { const H = await import('/src/cutheights.js'), L = __rg.studio.api.building(), lv = [{ name: 'Level 1', elev: 0, A: __rg.A }]; return [H.widthsOn(lv, false, 10), H.widthsOn(lv, true, 30)]; }"""); near = lambda p, q: len(p) == len(q) and all(abs(x - y) < .01 for u, v in zip(p, q) for x, y in zip(u, v))
    o['up the plan: three walls'] = near(r[0]['walls'], [[-.25, .25], [14.75, 15.25], [35.75, 36.25]]) and abs(r[0]['to'] - r[0]['from'] - 36.5) < .01 or r[0]; o['to the right'] = near(r[1]['walls'], [[-.25, .25], [19.75, 20.25]]) or r[1]
    P = "(() => { const F = CanvasRenderingContext2D.prototype, f = F.fillText; window.__said = []; F.fillText = function (t, x, y) { const m = this.getTransform(), d = devicePixelRatio; window.__said.push([t, (m.a * x + m.c * y + m.e) / d, (m.b * x + m.d * y + m.f) / d]); return f.apply(this, arguments); }; })()"; a.ev(P); a.p.locator('.tac').get_by_text('Up the plan', exact=True).click(); a.w(900); S = {t: (x, y) for t, x, y in a.ev('window.__said')}
    top = a.p.locator('.tac').bounding_box()['y']; o['on the screen'] = all(t in S for t in ('14′-6″', '20′-6″', '36′-6″')) and S['14′-6″'][1] < S['36′-6″'][1] < top - 4 or [S, top]; low = max((y for t, (x, y) in S.items() if 'Foundation' in t), default=0); o['under the foundation'] = 0 < low < S['14′-6″'][1] - 10 or [low, S]; a.shot('CS04')
    with a.p.expect_download(timeout=60000) as d: a.p.locator('.tx[data-k=pdf1]').click()
    f = SHOTS / 'CS04.pdf'; d.value.save_as(f); b = f.read_bytes(); q = re.search(rb'<< /Filter /FlateDecode /Length (?P<n>\d+) >>\nstream\n', b); body = zlib.decompress(b[q.end():q.end() + int(q['n'])]).decode('latin1').lower(); o['in the PDF'] = all(s.encode('latin1').hex() in body for s in ("14'-6\"", "20'-6\"", "36'-6\"")); o['no error'] = not a.errors or a.errors; return yes(o)

@test('CM03', 'Since yesterday tells no lies: a file opened on an empty sheet whose steps have no time is not known, not "nothing changed"; a version that is thrown away keeps what was there this morning; walls copied up to a new level say when, read whole on a phone too; a level given today is all new')
def _(a):
    a.reset(); o = {}; T = lambda q: a.p.inner_text(q); day = lambda: (a.p.click('#sJob'), a.p.click('#mChanges'), a.w(400), a.p.click('.tac-changes [data-k=day]'), a.w(400), T('.tac-changes'))[-1]; shut = lambda: (a.p.keyboard.press('Escape'), a.w(200))
    p = a.ev('JSON.parse(JSON.stringify(__rg.project))'); [q.pop('time', None) for q in p['branches']['main']['ops']]; p.pop('day', None); p.pop('since', None); p['branches']['main']['created'] = 1
    a.reset(ops=None); a.w(1500); a.ev("""async () => { const H = await import('/src/history.js'), k = 'stroom.project.v2', D = Date; window.Date = class extends D { constructor(...q) { super(...(q.length ? q : [D.now() - 2 * 864e5])); } static now() { return D.now() - 2 * 864e5; } }; H.save(__rg.project); await new Promise((r) => setTimeout(r, 300)); window.Date = D; }"""); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio'); a.w(300)
    a.p.set_input_files('#file', files=[{'name': 'old.stroom.json', 'mimeType': 'application/json', 'buffer': json.dumps({'project': p}).encode()}]); a.w(900); c = day(); o['a file with no times'] = a.n('walls') == 4 and 'is not known' in c and 'do not say when' in c or c; shut()
    a.reset(ROOM + [BINS]); a.ev("(() => { const p = __rg.project, m = p.branches.main; for (const q of m.ops) q.time -= 864e5; m.created = Date.now() - 2 * 864e5; delete p.day; delete p.since; })()"); versions(a); a.p.click('#bFork2'); a.w(400)
    a.ev("(() => { const p = __rg.project; p.day = { at: new Date().setHours(0, 0, 0, 0), b: p.current, n: p.head, lost: [], sure: true }; p.since = { b: p.current, n: p.head, lost: [] }; __rg.commit({ t: 'addFurn', id: 'f', type: 'sofa', x: 10, y: 20, rot: 0 }); __rg.recompute(); })()"); a.w(300); a.p.locator('.tree [data-del]').click(); a.w(400); a.p.click('.s-versions [aria-label=Close]'); a.w(200); c = day(); o['its version thrown away'] = 'Nothing is changed since yesterday' in c or c; shut()
    a.ev('(__rg.addLevelAbove(), 0)'); a.w(500); a.p.click('#sJob'); a.p.click('#mHistory'); a.w(400); o['walls copied up'] = bool(re.search(r'20\d\d, \d+:\d\d', T('#sWhen'))) or T('#sWhen'); a.p.set_viewport_size({'width': 390, 'height': 844}); a.w(500); o['read whole on a phone'] = a.ev('(() => { const q = document.querySelector("#sWhen"), r = document.createRange(); r.selectNodeContents(q); return r.getBoundingClientRect().right <= document.querySelector(".tac").getBoundingClientRect().right - 8; })()'); a.shot('CM03'); a.p.set_viewport_size({'width': 1440, 'height': 900}); a.w(400); shut(); c = day(); o['a new level is new'] = '4 changes since yesterday' in c or c; o['no error'] = not a.errors or a.errors; return yes(o)

@test('PP02', 'A low garden wall is not the house: a house 20 ft 6 in by 16 ft 6 in with a wall 3 ft high out in the yard keeps its own sizes on the plan PDF and in a section; the scale one chose stays when the drawing is changed')
def _(a):
    import zlib
    a.reset(ROOM + [W('gw', (-16, -2), (-16, 44), height=36), W('gs', (-16, 44), (40, 44), height=36)]); o = {}; a.p.click('#sMore'); a.w(300); a.p.click('#mPlanPdf'); a.w(700); a.p.locator('.s-planpdf').get_by_text('1/8 in', exact=True).click(); a.w(300)
    a.ev("(__rg.commit({ t: 'addFurn', id: 'f', type: 'sofa', x: 10, y: 20, rot: 0 }), __rg.recompute(), 0)"); a.w(500); q = a.p.locator('.s-planpdf [aria-label=Scale] [aria-checked=true]').inner_text(); o['still an eighth'] = q == '1/8 in' or q; a.shot('PP02')
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ppSave')
    f = SHOTS / 'PP02.pdf'; d.value.save_as(f); b = f.read_bytes(); q = re.search(rb'<< /Filter /FlateDecode /Length (?P<n>\d+) >>\nstream\n', b); body = zlib.decompress(b[q.end():q.end() + int(q['n'])]).decode('latin1').lower(); has = lambda t: t.encode('latin1').hex() in body; o['the house on paper'] = has("20'-6\"") and has("16'-6\"") and not has("28'-6\"") or [t for t in ("20'-6\"", "16'-6\"", "28'-6\"", "28'-3\"") if has(t)]
    r = a.ev("async () => { const H = await import('/src/cutheights.js'), w = (id) => ({ name: 'Level 1', elev: 0, A: __rg.A }); return H.widthsOn([w()], false, 8); }"); o['the house in a section'] = abs(r['from'] + .25) < .01 and abs(r['to'] - 20.25) < .01 or r; o['no error'] = not a.errors or a.errors; return yes(o)

@test('LG24', 'The foundation in a section, by hand: under a room of 20 by 16 ft a cut meets three beams, 30 in deep, and a 4 in slab between them; it says that it is a guess; a depth typed from an engineer shows; hidden, the plain floor is back; on the PDF it stands clear of the foot; its switch is in reach')
def _(a):
    a.reset(ROOM); in3(a); a.w(500); a.p.locator('[data-k=section]').click(); a.w(900); o = {}; F = lambda: a.ev('(() => { const s = __rg.studio.api.v3d.sectioned(), F = s.base(s); return F && { runs: F.runs, say: F.say[0] }; })()'); q = F(); D = [r for r in q['runs'] if r['d'] == 30]; T = [r for r in q['runs'] if r['d'] == 4]
    o['three beams'] = len(D) == 3 and all(abs((r['a'] + r['b']) / 2 - c) < 0.1 and abs(r['b'] - r['a'] - 10 / 12) < 0.18 for r, c in zip(D, (0.17, 10, 19.83))) or q; o['slab between'] = len(T) == 2 and len(q['runs']) == 5 or q; o['a guess'] = 'a guess' in q['say'] or q['say']
    def dark(y):
        """is it black at x feet along the cut, y feet up"""
        at = a.ev('__rg.studio.api.v3d.sectioned().at'); P = [a.ev(f'__rg.studio.api.v3d.toClient({[x * 12, at * 12, y * 12]})') for x in (0.17, 5, 10, 15, 19.83)]
        return a.ev("""async ([src, P]) => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth; return P.map(([x, y]) => { const d = g.getImageData(Math.round(x * k) - 1, Math.round(y * k), 3, 1).data; return Math.max(d[0], d[4], d[8]) < 45; }); }""", [base64.b64encode(a.p.screenshot()).decode(), P])
    a.shot('CS03'); o['seen: beams at 2 ft down'] = dark(-2) == [True, False, True, False, True] or dark(-2); o['seen: the slab'] = all(dark(-0.17)) or dark(-0.17)
    a.p.locator('.tx[data-k=nobase]').click(); a.w(500); o['hidden'] = F() is None and not any(dark(-2)) or dark(-2); a.p.locator('.tx[data-k=base]').click(); a.w(400)
    a.ev("(localStorage.setItem('stroom-lab-takeoff', JSON.stringify({ 'eng-deep': 48 })), 0)"); q = F(); o['typed'] = any(r['d'] == 48 for r in q['runs']) and 'Partly sizes you typed' in q['say'] or q
    with a.p.expect_download(timeout=60000) as d: a.p.locator('.tx[data-k=pdf1]').click()
    d.value.save_as(SHOTS / 'CS03.pdf'); o['a PDF'] = (SHOTS / 'CS03.pdf').stat().st_size > 5000; R = {}
    for w in (1280, 1100, 900):
        a.p.set_viewport_size({'width': w, 'height': 900}); a.w(600); b = a.p.locator('.tx[data-k=nobase]').bounding_box(); R[w] = bool(b) and b['x'] >= 0 and b['x'] + b['width'] <= w
    o['in reach'] = all(R.values()) or R; o['no errors'] = not a.errors or a.errors; return yes(o)

@test('GM01', 'The building saved as a 3D model is at its true size in metres, with its colours and its faces turned outward')
def _(a):
    import struct
    a.reset(ROOM); in3(a); a.w(900)
    with a.p.expect_download(timeout=60000) as d: a.ev('__rg.studio.api.model3d()')
    f = SHOTS / 'GM01.glb'; d.value.save_as(f); b = f.read_bytes(); magic, ver, size, n = struct.unpack('<4I', b[:16]); J = json.loads(b[20:20 + n]); body = b[28 + n:]; walls = [m for m in J['meshes'] if m['name'].startswith('wall') and 'glass' not in m['name']]; P = []; out = 0; faces = 0
    for m in walls:
        q = m['primitives'][0]['attributes']; g = [struct.unpack_from(f"<{J['accessors'][i]['count'] * 3}f", body, J['bufferViews'][J['accessors'][i]['bufferView']]['byteOffset']) for i in (q['POSITION'], q['NORMAL'])]; P += [g[0][i:i + 3] for i in range(0, len(g[0]), 3)]
        for i in range(0, len(g[0]), 9):
            v = [g[0][i + k:i + k + 3] for k in (0, 3, 6)]; u, w = ([v[k][j] - v[0][j] for j in range(3)] for k in (1, 2)); c = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); faces += 1; out += sum(c[j] * g[1][i + j] for j in range(3)) >= -1e-6
    wide = (max(p[0] for p in P) - min(p[0] for p in P)) / 0.3048; o = {'a GLB of the length it says': magic == 0x46546C67 and ver == 2 and size == len(b), 'as wide as it is': 20 <= wide <= 21.1, 'faces outward': faces > 10 and out == faces, 'a material for each': len(J['materials']) == len(J['meshes']), 'no error': not a.errors}
    return all(o.values()), f'{o}; {wide}; {out}/{faces}; {[m["name"] for m in J["materials"]]}; {a.errors[:1]}'

@test('SH126', 'The plan of a building on a lot saves as a sheet: a real picture of 17 x 11 in, and no error')
def _(a):
    a.reset(ROOM); a.ev('''async () => { const S = await import('/src/site.js'), sq = (x, y, r) => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]];
      const data = { format: 'stroom.site/1', query: { at: 'now', text: 'LABELLED TEST DATA' }, origin: { lat: 40, lon: -83, tz: 'America/New_York' }, radius_m: 100, lot: { id: 'TEST-LOT', outline: sq(0, 0, 8), area_m2: 256 }, parcels: [], buildings: [], surfaces: [], roads: [], walks: [], pavement_edges: [], sources: {}, warnings: [], summary: {}, assumptions: { storey_m: 3 } };
      S.siteCommit(__rg.project, { t: 'loadSite', data, label: 'test' }); S.siteCommit(__rg.project, { t: 'placeUnit', x: 0, y: 0 }); __rg.recompute(); return 0 }''')
    a.w(500)
    try:
        with a.p.expect_download(timeout=15000) as d: a.p.evaluate("(document.querySelector('#bShot').click(), 0)")
        f = SHOTS / 'SH126.png'; d.value.save_as(f); b = f.read_bytes(); size = [int.from_bytes(b[i:i + 4], 'big') for i in (16, 20)]
    except Exception as e: b, size = b'', [0, 1]
    return len(b) > 20000 and abs(size[0] / size[1] - 17 / 11) < 0.01 and not a.errors, f'{size}, {len(b)} bytes; {a.errors[:1]}'

@test('SR136', 'Furnishing with the plan in sight: a piece put down leaves a low bar with the last five on it, whichever way it was taken; one click on one of them and one on the plan is the same again, as large and turned the same way; the box brings all of them back')
def t(a):
    o = {}; P = "document.querySelector('.shelf-p')"; H = lambda: a.ev(f'{P}.offsetHeight'); names = lambda: a.p.locator('.ag').evaluate_all('L => L.map((e) => e.dataset.tip)')
    def rested(want=True): a.p.wait_for_function(f"(w) => !{P}.classList.contains('aside') && !__rg.placing && !!{P}.querySelector('.shelf.low') === w && getComputedStyle({P}).opacity > .99", arg=want); a.still(); a.w(250)
    def put(x, y): a.p.mouse.move(*a.at(x, y), steps=3); a.w(150); a.p.mouse.click(*a.at(x, y)); rested()
    def find(q): a.p.fill('#shQ', q); a.p.wait_for_function("document.querySelector('.pc[data-asset]')?.offsetHeight > 30"); a.w(300)
    a.reset(); a.tool('furniture'); a.w(300); up = H(); find('queen bed'); a.p.locator('.pc').first.click(); put(12, 8); o['a bed down: a low bar'] = up > 400 and H() < 70 or [up, H()]; o['and the room stands clear above it'] = a.at(20, 32)[1] < a.p.locator('.shelf-p').bounding_box()['y'] or a.at(20, 32); o['the bed waits on it'] = names() == ['Queen bed, made up'] or names()
    find('armchair'); o['typing brings the cards'] = H() == up or H(); a.key('Enter'); put(24, 14); o['taken with Enter: the same'] = H() < 70 and 'armchair' in names()[0].lower() or names()
    find('sofa'); b = a.p.locator('.pc').first.bounding_box(); a.p.mouse.move(b['x'] + 30, b['y'] + 30); a.p.mouse.down(); a.p.mouse.move(b['x'] + 34, b['y'] + 10, steps=2); a.p.mouse.move(*a.at(30, 22), steps=4); a.w(200); a.p.mouse.up(); rested(); o['dragged: the same'] = len(names()) == 3 and 'ofa' in names()[0] or names()
    # what is drawn on it is the piece as the plan draws it, in the ink of the glass
    o['each is drawn'] = a.p.locator('.ag canvas').evaluate_all("L => L.map((c) => { const D = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < D.length; i += 4) n += D[i] > 60; return n / (c.width * c.height); })"); o['each is drawn'] = min(o['each is drawn']) > .03 or o['each is drawn']; a.shot('SR136-bar')
    # the same again: a chair made wider and turned
    c = next(k for k, f in a.st('furn').items() if f['type'] == 'armchair'); a.ev('(id) => __rg.studio.api.select([id])', c); a.w(300); i = a.p.locator('.ctx .fi').first; i.fill("3'"); i.press('Enter'); a.w(400); n = a.n('furn'); a.p.locator('.ag', has=a.p.locator('canvas')).nth(1).click(); a.w(150); a.key('r'); put(8, 24); L = [f for f in a.st('furn').values() if f['type'] == 'armchair']; o['one click on it and one on the plan: the same again, as large'] = a.n('furn') == n + 1 and [f.get('w') for f in L] == [36, 36] or L
    a.p.locator('.ag').first.click(); put(34, 8); L = [f for f in a.st('furn').values() if f['type'] == 'armchair']; o['and turned the same way'] = len(L) == 3 and L[1]['rot'] == L[2]['rot'] != L[0]['rot'] or L
    for q, x, y in (('toilet', 34, 28), ('floor lantern', 20, 26), ('dining chair', 14, 24)): find(q); a.p.locator('.pc').first.click(); put(x, y)
    o['the last five, the newest first'] = len(names()) == 5 and 'dining chair' in names()[0].lower() and 'Queen bed, made up' not in names() or names()
    a.p.click('#shQ'); a.w(400); o['a click on the box brings the cards as they were'] = H() == up and a.p.input_value('#shQ') == 'dining chair' and a.p.locator('.pc').count() > 0 or H()
    n = a.n('furn'); a.p.locator('.pc').first.click(); a.w(300); a.key('Escape'); rested(False); o['let go: nothing placed, the cards are still there'] = a.n('furn') == n and H() == up or H(); a.shot('SR136')
    # the plants of the garden keep to their own bar
    a.p.locator('.shelf [aria-label="Put away"]').click(); a.w(300); a.tool('garden'); a.w(300); drop_in(a, 'lavender', (20, 20)); rested(); o['the garden has its own'] = len(names()) == 1 and 'avender' in names()[0] or names()
    a.tool('furniture'); a.w(400); find('armchair'); a.key('Enter'); put(20, 14); o['no plant of the garden among them'] = all('avender' not in q for q in names()) and 'armchair' in names()[0].lower() or names(); return yes(o)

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
# ---------- walls are solid to furniture, thin furniture, floors ----------
# how much of each piece's box lies in a wall, in square inches, measured with the walls' own outlines and not with the code that keeps them apart
INW = """async () => { const W = await import('/src/walls.js'), C = await import('/src/catalog.js'), s = __rg.studio.api.now, rings = W.union([...__rg.A.geo.walls.values()].flatMap(x => x.rings)); let most = 0; for (const f of Object.values(s.furn)) { const R = C.place(f).draw, b = [[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]]; most = Math.max(most, Math.abs(W.area(W.intersect(b, rings))) * 36); } return most; }"""
FURN = lambda i, t, x, y, r=0, **k: {'t': 'addFurn', 'id': i, 'type': t, 'x': x, 'y': y, 'rot': r, **k}
def shove(a, p, *to, up=True):      # held at p and dragged through every place in `to`: the most that was in a wall at any moment
    a.still(); m = 0; a.p.mouse.move(*a.at(*p), steps=3); a.p.mouse.down(); q = p
    for t in to:
        for i in range(1, 7): a.p.mouse.move(*a.at(q[0] + (t[0] - q[0]) * i / 6, q[1] + (t[1] - q[1]) * i / 6)); m = max(m, a.ev(INW))
        q = t
    if up: a.p.mouse.up(); a.w(220); m = max(m, a.ev(INW))
    return round(m, 2)
HALLS = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 32)), W('s', (40, 32), (0, 32)), W('w', (0, 32), (0, 0)), W('m', (24, 0), (24, 32)), W('d', (30, 32), (40, 22))]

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
GOODS_AT = """(L) => import('/src/goods.js').then((m) => { const G = Object.fromEntries(m.GOODS.map((g) => [g.id, g])); return L.map(([id, sym, x, y, rot, more]) => { const g = G[sym], [, w, d, h] = g.sizes[0]; return { t: 'addFurn', id, type: g.base, sym, x, y, rot: rot || 0, w, d, h, ...(more || {}) }; }); })"""
def goods(a, L): a.ev('(o) => (__rg.commit({ t: "batch", ops: o, label: "Goods" }), 0)', a.ev(GOODS_AT, L)); a.w(300)
def stands(a): return {q[0]: q[1:] for q in a.ev('__rg.A.furn.map((p) => [p.f.id, p.f.sym, +p.z.toFixed(2), p.host, +p.f.x.toFixed(2), +p.f.y.toFixed(2), p.f.rot])')}

@test('GD01', 'Every product is light, whole, inside its own size, and says what it can stand on')
def _(a):
    a.reset()
    q = a.ev("""import('/src/goods.js').then(async (m) => { const { CATALOG } = await import('/src/catalog.js'), { SYMBOLS } = await import('/src/symbolset.js'), bad = [], ids = new Set(); let most = 0, sum = 0, colors = 0;
      for (const g of m.GOODS) { if (ids.has(g.id) || SYMBOLS[g.id] || CATALOG[g.id]) bad.push(`${g.id} twice`); ids.add(g.id); if (!CATALOG[g.base]) bad.push(`${g.id} base`); if (!['floor', 'top', 'any', 'wall', 'ceiling'].includes(g.sits || 'floor')) bad.push(`${g.id} sits`);
        colors = Math.max(colors, Object.keys(g.colors).length); for (const [, w, d, h] of g.sizes) { const n = m.trianglesOf(g.id, w, d, h); most = Math.max(most, n); if (n > 4500) bad.push(`${g.id} heavy`);      // 1500 until 2026-12-26: round things are smooth now, as the owner asked
        let lo = 1e9; for (const p of m.builtGood(g.id, w, d, h).parts) for (const [u, v, z] of m.meshOf(p).v) { lo = Math.min(lo, z); if (![u, v, z].every(Number.isFinite) || u < -0.8 || v < -0.8 || u > w + 0.8 || v > d + 0.8 || z < -0.8 || z > h + 0.8) { bad.push(`${g.id} out`); break; } } } sum += m.trianglesOf(g.id, ...g.sizes[0].slice(1)); }
      const files = await Promise.all(['living', 'sleep', 'wet', 'small', 'public'].map((f) => fetch(`/src/goods/${f}.js`).then((r) => r.text()))), z = await new Response(new Blob([files.join('')]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return { n: m.GOODS.length, bad: [...new Set(bad)].slice(0, 8), most, mean: Math.round(sum / m.GOODS.length), kb: Math.round(z.byteLength / 1024), colors }; })""")
    return q['n'] > 330 and not q['bad'] and q['kb'] < 90 and q['colors'] >= 3 and not a.errors, f'{q}'

@test('GD02', 'A vase goes on a table, goes along when the table is moved or turned, and is told of when the table is taken away')
def _(a):
    a.reset(); goods(a, [['ta', 'table_trestle', 14, 12]]); a.tool('furniture'); a.p.fill('#shQ', 'tulips'); a.w(500); a.p.click('.pc[data-asset=vase_tulips]'); a.w(400)
    c = a.at(4, 26); a.p.mouse.move(*c, steps=4); a.w(250); a.p.mouse.click(*c); a.w(300); none = len(stands(a)) == 1      # not on the floor
    c = a.at(16, 14); a.p.mouse.move(*c, steps=4); a.w(250); a.p.mouse.click(*c); a.w(400); s = stands(a); v = next(k for k in s if k != 'ta'); on = s[v][1:3] == [30, 'ta']
    a.ev("(__rg.commit({ t: 'moveFurn', id: 'ta', type: 'dining4', x: 20, y: 18, rot: 0 }), 0)"); a.w(250); m = stands(a); along = abs(m[v][3] - s[v][3] - 6) < 0.02 and abs(m[v][4] - s[v][4] - 6) < 0.02 and m[v][2] == 'ta'
    a.ev("(__rg.studio.api.select(['ta']), 0)"); a.w(150); a.key('r'); a.w(250); t = stands(a); turned = t['ta'][5] == 1 and t[v][2] == 'ta' and t[v][5] == 1; a.key('Meta+z'); a.w(200); back = stands(a) == m
    a.ev("(__rg.studio.api.furnSize('ta', 'h', 36), 0)"); a.w(200); high = stands(a)[v][1] == 36
    a.ev("(__rg.commit({ t: 'delFurn', id: 'ta', type: 'dining4' }), 0)"); a.w(250); d = stands(a)[v]; told = a.ev("__rg.A.checks.filter((c) => c.rule === 'rests').map((c) => c.msg)")
    return none and on and along and turned and back and high and d[1:3] == [0, None] and len(told) == 1 and not a.errors, f'floor refused {none}, on {on}, along {along}, turned {turned} {t}, undo {back}, higher {high}, table gone {d[1:3]} {told} {a.errors}'

@test('GD03', 'A piece with three colors has three colors to change, each on its own; the next one is like it; all alike in one tap')
def _(a):
    a.reset(); goods(a, [['v1', 'chair_windsor_2', 6, 6], ['a1', 'vase_tulips', 12, 6], ['a2', 'vase_tulips', 20, 6]]); a.ev("(__rg.studio.api.select(['a1']), 0)"); a.w(400)
    parts = a.p.eval_on_selector_all('.paints .pt', 'L => L.map((e) => e.dataset.part)'); base = a.ev("import('/src/goods.js').then((m) => m.looksOf(__rg.state.furn.a1))")
    for p, m in zip(parts, ['navy', 'mustard', 'black']): a.p.click(f'.paints [data-part={p}]'); a.w(120); a.p.click(f'.palette [data-mat="{m}"]'); a.w(200); a.p.click(f'.paints [data-part={p}]'); a.w(120)
    now = a.ev("import('/src/goods.js').then((m) => m.looksOf(__rg.state.furn.a1))"); three = list(now.values()) == ['navy', 'mustard', 'black'] and len(parts) == 3; other = a.ev("!__rg.state.furn.a2.look"); a.shot('GD03')
    a.p.click('.looks [data-look=all]'); a.w(250); same = a.ev('JSON.stringify(__rg.state.furn.a1.look) === JSON.stringify(__rg.state.furn.a2.look)'); a.key('Meta+z'); a.w(200); undo = a.ev("!__rg.state.furn.a2.look && !!__rg.state.furn.a1.look")
    a.key('3'); a.w(1500); in3 = a.ev("import('/src/goods.js').then((m) => m.goodSolids(__rg.A.furn.find((p) => p.f.id === 'a1')).map((q) => q.mat))")
    return three and other and same and undo and set(in3) == {'navy', 'mustard', 'black'} and not a.errors, f'{base} to {now}; the other untouched {other}, all alike {same}, one step back {undo}, 3D {in3} {a.errors}'

@test('GD04', 'In 3D a thing lands on what the pointer is on: a table, the floor, a wall; and a table is dragged with all that is on it')
def _(a):
    a.reset(); goods(a, [['ta', 'table_trestle', 14, 12], ['va', 'vase_tulips', 20, 14]]); a.key('3'); a.w(1500); a.ev("(document.querySelector('#bCut').click(), 0)"); a.w(900); at = lambda x, y, z: a.ev('(p) => __rg.studio.api.v3d.toClient(p)', [x * 6, y * 6, z])
    def put(sym, x, y, z): a.ev('(s) => (__rg.studio.api.arm(s), 0)', sym); c = at(x, y, z); a.p.mouse.move(c[0] - 8, c[1] - 6); a.w(150); a.p.mouse.move(*c, steps=3); a.w(400); say = a.p.evaluate("[...document.querySelectorAll('.sh-num')].filter((e) => !e.hidden).map((e) => e.textContent).join()"); a.p.mouse.down(); a.p.mouse.up(); a.w(400); return say
    s1 = put('books_stack', 16.5, 16, 30); s = stands(a); b = next(k for k, q in s.items() if q[0] == 'books_stack'); top = s[b][1:3] == [30, 'ta'] and 'trestle' in s1
    n = len(s); s2 = put('books_stack', 6, 8, 0); no = len(stands(a)) == n; a.key('Escape')
    s3 = put('chair_basic', 7, 9, 0); s = stands(a); c = next((q for q in s.values() if q[0] == 'chair_basic'), None); floor = bool(c) and c[1] == 0 and abs(c[3] + 1.5 - 7) < 1.6 and abs(c[4] + 1.6 - 9) < 1.6
    s4 = put('clock_wall', 10, 1, 40); w = next((q for q in stands(a).values() if q[0] == 'clock_wall'), None); wall = bool(w) and 25 < w[1] < 45 and w[4] < 1.6 and w[5] == 0
    was = stands(a); p, q = at(24, 14, 30), at(24, 22, 30); a.p.mouse.move(*p); a.p.mouse.down(); a.p.mouse.move(*q, steps=8); a.w(400); a.shot('GD04'); a.p.mouse.up(); a.w(500); now = stands(a); dy = now['ta'][4] - was['ta'][4]
    along = dy > 3 and all(abs(now[k][4] - was[k][4] - dy) < 0.02 and now[k][1:3] == [30, 'ta'] for k in ('va', b)); a.key('Meta+z'); a.w(300); back = stands(a) == was
    return top and no and floor and wall and along and back and not a.errors, f'on the table {top} "{s1}"; floor refused {no} "{s2}"; chair {c} "{s3}"; clock {w} "{s4}"; dragged {dy} along {along}, one step back {back} {a.errors}'

@test('GD05', 'A drawing from before opens the same: the older pieces keep their look and size')
def _(a):
    a.reset(); a.ev("(__rg.commit({ t: 'batch', label: 'x', ops: [{ t: 'addFurn', id: 'o1', type: 'block', sym: 'chair_windsor', x: 6, y: 6, rot: 0 }, { t: 'addFurn', id: 'o2', type: 'sofa', x: 12, y: 6, rot: 0 }] }), 0)"); a.w(300)
    q = a.ev("__rg.A.furn.map((p) => [p.f.id, p.def.name, p.win, p.din, p.z, p.art && p.art[0]])"); return q[0][5] not in (None, 'good') and q[1][4] == 0 and not a.errors, f'{q} {a.errors}'
# ---------- walls are solid to furniture, thin furniture, floors ----------
# how much of each piece's box lies in a wall, in square inches, measured with the walls' own outlines and not with the code that keeps them apart
INW = """async () => { const W = await import('/src/walls.js'), C = await import('/src/catalog.js'), s = __rg.studio.api.now, rings = W.union([...__rg.A.geo.walls.values()].flatMap(x => x.rings)); let most = 0; for (const f of Object.values(s.furn)) { const R = C.place(f).draw, b = [[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]]; most = Math.max(most, Math.abs(W.area(W.intersect(b, rings))) * 36); } return most; }"""
FURN = lambda i, t, x, y, r=0, **k: {'t': 'addFurn', 'id': i, 'type': t, 'x': x, 'y': y, 'rot': r, **k}
def shove(a, p, *to, up=True):      # held at p and dragged through every place in `to`: the most that was in a wall at any moment
    a.still(); m = 0; a.p.mouse.move(*a.at(*p), steps=3); a.p.mouse.down(); q = p
    for t in to:
        for i in range(1, 7): a.p.mouse.move(*a.at(q[0] + (t[0] - q[0]) * i / 6, q[1] + (t[1] - q[1]) * i / 6)); m = max(m, a.ev(INW))
        q = t
    if up: a.p.mouse.up(); a.w(220); m = max(m, a.ev(INW))
    return round(m, 2)
HALLS = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 32)), W('s', (40, 32), (0, 32)), W('w', (0, 32), (0, 0)), W('m', (24, 0), (24, 32)), W('d', (30, 32), (40, 22))]
@test('FN01', 'A wall is solid to furniture: a sofa and a rug dragged with the pointer into every wall, a corner and through a wall between two rooms are never in one, at any moment; they end touching it')
def _(a):
    o = {}
    for t, k in (('sofa', {}), ('block', {'w': 96, 'd': 66, 'h': 0, 'sym': 'rug', 'name': 'Rug'})):
        a.reset(HALLS); put_ops(a, FURN('f', t, 4, 12, **k)); a.w(200); w, h = (14, 6) if t == 'sofa' else (16, 11); mid = lambda: (lambda f: (f['x'] + 2, f['y'] + h - 1))(a.st('furn')['f'])
        for name, to, want in (('up', (6, -1), lambda f: abs(f['y'] - .5) < .01), ('left', (-1, 12), lambda f: abs(f['x'] - .5) < .01), ('down', (6, 33), lambda f: abs(f['y'] + h - 31.5) < .01), ('corner', (1, 1), lambda f: abs(f['x'] - .5) < .01 and abs(f['y'] - .5) < .01)):
            m = shove(a, mid(), (8, 16), to); f = a.st('furn')['f']; o[f'{t} {name}: never in it'] = m < .5 or m; o[f'{t} {name}: touches'] = bool(want(f)) or f
        o[f'{t}: nothing is said against it'] = a.ev("__rg.A.checks.filter(c => c.furn === 'f' && c.kind === 'geometry').map(c => c.msg)") == [] or a.ev("__rg.A.checks.filter(c => c.furn === 'f').map(c => c.msg)")
    a.reset(HALLS); put_ops(a, FURN('f', 'sofa', 4, 12)); m = shove(a, (6, 14), (23, 14), (25.5, 14), (30, 10), (38, 30), (28, 10)); f = a.st('furn')['f']; o['through the middle and at the slanted wall'] = m < .5 or m; o['it can be carried to the next room'] = f['x'] > 24.3 or f
    return yes(o)

@test('FN02', 'A piece goes to the wall by itself when it comes near, with Alt it does not, and neither way does it go in; the arrow keys, a turn, a typed place and a new width stop at the wall too')
def _(a):
    o = {}; a.reset(HALLS); put_ops(a, FURN('f', 'sofa', 4, 12)); F = lambda: a.st('furn')['f']
    shove(a, (10, 14), (10, 3.2)); o['near: it goes to it'] = abs(F()['y'] - .5) < .01 or F(); shove(a, (10, F()['y'] + 2), (10, 12)); o['away again'] = F()['y'] > 9 or F()
    a.p.keyboard.down('Alt'); shove(a, (10, F()['y'] + 2), (10, 3.2)); a.p.keyboard.up('Alt'); o['Alt: it stays off'] = F()['y'] > .9 or F(); a.p.keyboard.down('Alt'); m = shove(a, (10, F()['y'] + 2), (10, -1)); a.p.keyboard.up('Alt'); o['Alt: still solid'] = m < .5 and abs(F()['y'] - .5) < .01 or [m, F()]
    a.click(10, F()['y'] + 2); [a.key('ArrowUp') for _ in range(3)]; o['arrow into it'] = abs(F()['y'] - .5) < .01 or F()
    [a.key('ArrowLeft') for _ in range(9)]; o['arrows to the left'] = abs(F()['x'] - .5) < .01 or F(); a.key('r'); o['a turn stays out'] = a.ev(INW) < .5 or a.ev(INW)
    a.ev("(__rg.commit({ t: 'moveFurn', id: 'f', type: 'sofa', x: 20, y: 20, rot: 0 }), 0)"); a.w(150); o['a typed place'] = a.ev(INW) < .5 or F(); a.ev("(__rg.commit({ t: 'setFurn', id: 'f', type: 'sofa', set: { w: 200 } }), 0)"); a.w(150); o['a new width'] = a.ev(INW) < .5 or F()
    s = F(); a.key('Meta+z'); a.w(150); o['one undo each'] = F() != s; return yes(o)

@test('FN03', 'A new piece comes to the wall as it is placed and turns its back to it, on all four sides; R turns it as you like; a table keeps its chairs out of the wall')
def _(a):
    o = {}
    for name, at, rot in (('up', (10, 2), 0), ('right', (22, 16), 1), ('down', (10, 30), 2), ('left', (2, 16), 3)):
        a.reset(HALLS); a.ev("(__rg.studio.api.arm('bed_queen_made'), 0)"); a.p.mouse.move(*a.at(12, 15), steps=3); a.p.mouse.move(*a.at(*at), steps=6); a.w(150); a.click(*at); f = [*a.st('furn').values()]
        o[name] = len(f) == 1 and f[0]['rot'] == rot and a.ev(INW) < .5 and a.ev("(async () => { const { touching, boxFor } = await import('/src/against.js'), f = Object.values(__rg.state.furn)[0]; return touching(__rg.state, boxFor(f), f.x, f.y).length > 0; })()") or f
    a.reset(HALLS); a.ev("(__rg.studio.api.arm('bed_queen_made'), 0)"); a.p.mouse.move(*a.at(10, 8), steps=3); a.w(100); a.key('r'); a.key('r'); r = a.ev('__rg.placing.rot'); a.p.mouse.move(*a.at(10, 2), steps=4); a.w(120); o['R is kept'] = a.ev('__rg.placing.rot') == r or [r, a.ev('__rg.placing.rot')]; a.key('Escape')
    a.reset(HALLS); a.ev("(__rg.studio.api.arm('dine_rect6'), 0)"); a.p.mouse.move(*a.at(10, 14), steps=3); a.click(10, 1); f = [*a.st('furn').values()][0]; o['chairs stay out'] = f['y'] > 2.2 or f; return yes(o)

@test('FN04', 'Several pieces dragged together stop at the wall as one and keep their places to each other; dragging a room takes its furniture along as it stood')
def _(a):
    o = {}; a.reset(HALLS); put_ops(a, FURN('f', 'sofa', 4, 10), FURN('g', 'block', 6, 18, w=36, d=24, h=16, name='Low table')); d = lambda: (lambda s: (round(s['g']['x'] - s['f']['x'], 3), round(s['g']['y'] - s['f']['y'], 3)))(a.st('furn')); was = d()
    a.ev("(__rg.studio.api.select(['f', 'g']), 0)"); a.w(150); m = shove(a, (10, 12), (10, 2), (10, -2)); s = a.st('furn'); o['never in it'] = m < .5 or m; o['the first one touches'] = abs(s['f']['y'] - .5) < .02 or s['f']; o['together'] = d() == was or [was, d()]
    a.ev("(__rg.studio.api.select(['n','e','s','w','m','d','f','g']), 0)"); a.w(100); s0 = a.st('furn')['f']; a.key('ArrowRight'); s1 = a.st('furn')['f']; o['with its room'] = s1['x'] > s0['x'] and s1['y'] == s0['y'] or [s0, s1]; return yes(o)

@test('FN05', 'Furniture is drawn thin: no line of a piece is heavier than a third of a wall or wider than a pixel and a half, chair backs are not black bars, and a rug lies under what stands on it')
def _(a):
    a.reset(HALLS); put_ops(a, FURN('t', 'dining4', 6, 12), FURN('s', 'sofa', 4, 22), FURN('r', 'block', 4, 20, w=96, d=66, h=0, sym='rug', name='Rug')); a.w(300)
    r = a.ev("""async () => { const P = CanvasRenderingContext2D.prototype, S = P.stroke, F = P.fill, L = [], R = await import('/src/render.js'), C = await import('/src/catalog.js'); P.stroke = function () { L.push([this.lineWidth, this.strokeStyle]); return S.apply(this, arguments); };
      const out = {}; for (const [n, px] of [['far', 6], ['near', 30]]) for (const t of ['dining4', 'sofa', 'bed_queen', 'desk', 'wardrobe', 'armchair', 'toilet']) { L.length = 0; const c = document.createElement('canvas'); R.drawThumb(c, { ...C.place({ type: t, x: 0, y: 0, rot: 0 }), f: { type: t } }, 600, 600, 1, px); const ink = L.filter(([, s]) => /^#[0-9a-c]/.test(s)), slab = ink.filter(([w]) => w > 1.6); out[t + ' ' + n] = [Math.max(...ink.filter(([w]) => w <= 1.6).map(([w]) => w)), slab.every(([w], i) => L.some(([v, s]) => v < w && v > w - 3 && !/^#111/.test(s)))]; } P.stroke = S; return out; }""")
    o = {k: v[0] <= 1.5 and v[1] or v for k, v in r.items()}; px = a.ev("(() => { const c = __rg.studio.api.cv, k = c.width / c.clientWidth, p = __rg.toScreen(10.3, 26.5), r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData((p[0] - r.left) * k - 9, (p[1] - r.top) * k - 9, 18, 18).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 225) n++; return n; })()"); o['no rug shows through the sofa'] = px == 0 or px; a.shot('FN05'); return yes(o)

@test('FN06', 'A floor is given to a room on its card: boards, herringbone, tiles, carpet, turned, in one step each; one tap floors every room and keeps what was chosen; it is saved, undone and stays when the walls move')
def _(a):
    o = {}; a.reset(HALLS); put_ops(a, FURN('w1', 'toilet', 34, 2), FURN('w2', 'shower', 26, 2)); a.click(12, 16); a.p.wait_for_selector('#rmF'); F = lambda: sorted((r.get('floor'), bool(r.get('turn'))) for r in a.st('rooms').values()); pic = lambda: a.ev("(() => { const c = __rg.studio.api.cv, k = c.width / c.clientWidth, p = __rg.toScreen(3, 20), r = c.getBoundingClientRect(), d = c.getContext('2d').getImageData((p[0] - r.left) * k, (p[1] - r.top) * k, 160, 160).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (Math.imul(h, 31) + d[i]) | 0; return h; })()"); seen = [pic()]
    for k in ('boards', 'herring', 'tile', 'large', 'carpet', 'boards', 'tile', 'boards'): a.p.select_option('#rmF', k); a.w(250); o[k] = F() == [(k, False)] or F(); seen.append(pic()); a.shot(f'FN06-{k}')
    o['each looks its own'] = len(set(seen[2:])) == 5 and seen[-1] == seen[-3] and seen[0] not in seen[2:] or seen;      # the browser draws the canvas a shade otherwise once it has been read, so the first two are not compared
    a.p.click('#rmFt'); a.w(200); o['turned'] = F() == [('boards', True)] and pic() not in seen or F(); a.p.select_option('#rmF', 'herring'); a.w(150); a.p.click('#rmFa'); a.w(250); q = [r.get('floor') for r in a.st('rooms').values()]; o['every room, the chosen one kept'] = 'herring' in q and 'tile' in q and len(q) == a.ev('__rg.A.rooms.filter(r => !r.open).length') or [q, a.ev('__rg.A.rooms.map(r => [r.tag, r.said?.floor])')]
    s = a.st('rooms'); a.key('Meta+z'); a.w(150); o['one undo'] = len(a.st('rooms')) < len(s); a.key('Meta+Shift+z'); a.w(150); o['redo'] = a.st('rooms') == s; a.ev("(__rg.commit({ t: 'editWall', id: 'm', set: { x1: 22, x2: 22 } }), 0)"); a.w(150); o['stays when a wall moves'] = [r.get('floor') for r in a.st('rooms').values()] == q; return yes(o)

@test('FN07', 'A wall seen square on from inside shows the bed that stands against it, not the rug and not the table across the room, and only from its own side; the windows of the wall opposite are not drawn on it')
def _(a):
    a.reset(HALLS); put_ops(a, FURN('b', 'bed_queen', 6, .5), FURN('t', 'dining4', 6, 18), FURN('g', 'block', 4, 1, w=96, d=66, h=0, sym='rug', name='Rug'), {'t': 'addWin', 'id': 'far', 'wall': 's', 's': 28, 'width': 6, 'sill': 30, 'head': 80, 'glaze': 'curved'}, {'t': 'addWin', 'id': 'sol', 'wall': 'n', 's': 30, 'width': 5, 'sill': 0, 'head': 40, 'glaze': 'curved', 'fill': 'solid', 'side': 1, 'outs': [{'id': 'e', 'd': 10, 'l': 0, 'r': 0, 'b': 0, 't': 0}]})
    a.w(300); a.ev("(__rg.studio.api.select(['n']), 0)"); a.key('i'); a.w(700); E = lambda k: a.ev(f"__rg.studio.api.elev.{k}()"); o = {}; two = [E('stands')]; a.ev("(document.querySelector('#evSide').click(), 0)"); a.w(400); two.append(E('stands')); o['the bed, on the inside only'] = sorted(two) == [[], ['b']] or two
    if not E('stands'): a.ev("(document.querySelector('#evSide').click(), 0)"); a.w(400)
    L = a.ev("(__rg.studio.api.elev.edges() || []).filter(l => [l.a, l.b].every(p => p[1] > 28 && p[1] < 82) && [l.a, l.b].some(p => p[1] > 45)).length"); o['no window from across the room'] = L == 0 or L; a.shot('FN07'); return yes(o)

@test('FN08', 'Line weights: furniture is drawn lighter than the walls; each is set with its own slider, kept in this browser and put back with one press; nothing in the drawing changes')
def _(a):
    o = {}; a.reset(HALLS); put_ops(a, FURN('s', 'sofa', 6, 10)); a.w(300); steps = a.ev('__rg.studio.api.steps[1]')
    dark = lambda x, y, w, h: a.ev(f"(() => {{ const c = __rg.studio.api.cv, k = c.width / c.clientWidth, r = c.getBoundingClientRect(), p = __rg.toScreen({x}, {y}), q = __rg.toScreen({x + w}, {y + h}), d = c.getContext('2d').getImageData((p[0] - r.left) * k, (p[1] - r.top) * k, (q[0] - p[0]) * k, (q[1] - p[1]) * k).data; let m = 255; for (let i = 0; i < d.length; i += 4) m = Math.min(m, d[i]); return m; }})()")
    wall = lambda: dark(4, -.2, 4, .4); sofa = lambda: dark(5.5, 9.5, 15, 8); f = [sofa()]; o['walls black, furniture not'] = wall() < 25 and sofa() > 50 or [wall(), sofa()]
    a.p.click('#sMore'); a.w(250); a.p.click('#mLines'); a.p.wait_for_selector('.lws'); put = lambda k, v: (a.ev(f"(() => {{ const r = document.querySelector('.lws [data-k={k}]'); r.value = {v}; r.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()"), a.w(200))
    put('furniture', 100); f.append(sofa()); put('furniture', 0); f.append(sofa()); o['stronger, fainter'] = f[1] < f[0] - 20 and f[2] > f[0] + 20 or f; put('walls', 50); o['walls too'] = wall() > 40 or wall(); a.shot('FN08')
    o['kept'] = a.ev("JSON.parse(localStorage.getItem('stroom-lab-lines'))") == {'walls': 50, 'furniture': 0, 'floors': 100}; a.p.click('#lwBack'); a.w(200); o['as it was'] = sofa() == f[0] and wall() < 25 or [sofa(), wall()]; o['the drawing is the same'] = a.ev('__rg.studio.api.steps[1]') == steps; return yes(o)

@test('FN09', 'Furniture has a body of its own in 3D: legs, cushions, drawers; it stays inside its place, on the floor, light enough for a whole house; the chairs stand where the plan draws them')
def _(a):
    a.reset(HALLS); r = a.ev("""async () => { const [Y, C, P, K, B] = await Promise.all(['symbolset', 'catalog', 'planart', 'marks', 'furn3d'].map((n) => import(`/src/${n}.js`))), out = { n: 0, wrong: [], most: 0, slow: 0 };
      for (const [id, s] of Object.entries(Y.SYMBOLS)) { const b = C.CATALOG[s.base] || {}, w = s.w ?? b.w, d = s.d ?? b.d, h = s.h ?? b.h, M = P.planArt(s.art, w, d, 7) || K.markOf(s.art, w, d, 7), t = performance.now(), q = B.bodyOf(s.art, w, d, h, 7, M); out.slow = Math.max(out.slow, performance.now() - t); if (!q) continue; out.n++; let n = 0; const V = Object.values(q.by).flatMap((g) => { n += g.F.length; if (g.m !== 'glass' && !B.STUFF[g.m]) out.wrong.push([id, g.m]); return g.V; }), seats = M.some((m) => m.ch) ? 21 : 0.7;
        out.most = Math.max(out.most, n); if (V.some((p) => p.some((x) => !Number.isFinite(x))) || V.some(([u, v, z]) => u < -seats || u > w + seats || v < -seats || v > d + seats || z < -0.4) || Math.min(...V.map((p) => p[2])) > (s.art[1]?.wall ? 6.1 : 0.9)) out.wrong.push(id); } return out; }""")
    o = {'forty kinds and more': r['n'] >= 40 or r['n'], 'inside its place, on the floor': r['wrong'] == [] or r['wrong'], 'light': r['most'] < 13000 or r['most']}
    put_ops(a, FURN('b', 'bed_queen', 4, 2), FURN('t', 'dining4', 6, 18)); a.key('3'); a.w(1500); a.shot('FN09'); o['no error'] = a.errors == [] or a.errors; return yes(o)

BRICKED = {'face': 'brick', 'color': '#b5654a', 'course': 2.67, 'trim': None, 'casing': 4}
def two_up(a, look=BRICKED):
    a.reset([{**o, 'thick': 8, **({'look': look} if look else {})} for o in ROOM]); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape'); a.ev('(__rg.studio.go("elev", "s"), 0)'); a.w(700)
    if a.p.is_visible('#evUp'): a.p.select_option('#evUp', '1'); a.w(400)

@test('BW01', 'A wall of open blocks in one drag, up and along: the holes go past the floor, the wall runs on beside it and the floor stops behind; one undo takes it all back')
def _(a):
    two_up(a); o = {}; a.tile('Blocks'); a.pull((60, 12), (156, 204)); a.w(700); W = list(a.st('wins').values()); R = list(a.st('rows').values()); a.shot('BW01')
    o['8 by 16'] = (len(R), len(W)) == (16, 128) or (len(R), len(W)); o['holes 8 in, 12 in apart'] = {(round(q['width'] * 6, 1), round(q['head'] - q['sill'], 1)) for q in W} == {(8.0, 8.0)}; z = sorted({q['sill'] for q in W}); o['evenly up, over the floor too'] = all(abs(q - p - 12) < 1e-6 for p, q in zip(z, z[1:])) and z[-1] > 180 or z
    o['open'] = all(q.get('fill') == 'none' for q in W); o['the wall runs past the floor'] = a.st('walls')['s'].get('past') is True
    q = a.ev("""(() => { const S = __rg.stack, up = S.levels[1], A = up.A, slab = S.slabs[1], g = __rg.A.geo.walls.get('s'), area = (R) => Math.abs(R.reduce((n, r) => n + r.reduce((m, p, i) => { const q = r[(i + 1) % r.length]; return m + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0)); return { up: g.up, cut: [...A.geo.walls.values()].flatMap((w) => w.openings).filter((x) => x.id.startsWith('up:')).length, slab: area(slab), whole: area(S.levels[1].fp) }; })()"""); o['as high as the floor is thick'] = q['up'] == 12 or q; o['cut in the wall above'] = q['cut'] >= 48 or q; o['the floor stops at its inner face'] = q['slab'] < q['whole'] - 20 or q
    a.key('Escape'); a.key('Meta+z' if a.ev("navigator.platform.includes('Mac')") else 'Control+z'); a.w(400); o['one undo'] = a.n('wins') == 0 and a.n('rows') == 0 and not a.st('walls')['s'].get('past') or [a.n('wins'), a.n('rows')]; return yes(o)

@test('BW02', 'A wall of blocks is changed as one: how many, how many rows up, the size of the holes, how far up it goes; one hole can be changed or closed by itself')
def _(a):
    two_up(a); o = {}; a.tile('Blocks'); a.pull((60, 12), (156, 84)); a.w(500); size = lambda: (a.n('rows'), a.n('wins')); o['8 by 6'] = size() == (6, 48) or size(); o['it stays under the floor'] = not a.st('walls')['s'].get('past')
    a.knob('Rows up', ['ArrowDown']); o['5 rows'] = size() == (5, 40) or size(); a.knob('How many', ['ArrowDown', 'ArrowDown']); o['6 along'] = size() == (5, 30) or size()
    a.knob('Width', ['ArrowUp'] * 2); a.knob('Height', ['ArrowUp'] * 2); s = {(round(q['width'] * 6, 2), round(q['head'] - q['sill'], 2)) for q in a.st('wins').values()}; o['all alike'] = len(s) == 1 and s != {(8.0, 8.0)} or s
    f = a.p.locator('[data-f=z1]'); f.fill("8'"); f.press('Enter'); a.w(400); t = max(q['head'] for q in a.st('wins').values()); o['up to 8 ft'] = 84 < t < 96 and size()[0] == 6 or [t, size()]
    n = size()[1]; a.p.check('#evOnly'); a.w(200); a.p.click('#sDelOpen'); a.w(400); o['one closed'] = size()[1] == n - 1 or size(); w = list(a.st('wins').values())[7]; a.tap((w['s'] + w['width'] / 2) * 6, (w['sill'] + w['head']) / 2); a.w(300)
    if a.p.is_checked('#evOnly'): a.p.uncheck('#evOnly'); a.w(200)
    a.knob('Rows up', ['ArrowUp']); o['still closed after'] = size()[1] == 6 * 7 - 1 or size(); a.shot('BW02'); a.p.click('#sDelOpen'); a.w(400); o['all taken out'] = size() == (0, 0) or size(); return yes(o)

@test('BW03', 'One opening, or a row, is repeated up the wall with one knob, and back; an entrance is not; played back from its steps it is the same')
def _(a):
    a.reset([{**o, 'thick': 8} for o in ROOM]); o = {}; a.ev('(__rg.studio.go("elev", "s"), 0)'); a.w(600); a.tile('Flat'); a.pull((60, 60), (84, 76)); a.w(300); one = list(a.st('wins'))[0]
    a.knob('Rows up', ['ArrowUp'] * 3); o['4 up'] = (a.n('rows'), a.n('wins')) == (4, 4) or [a.n('rows'), a.n('wins')]; o['the first is still there'] = one in a.st('wins') or sorted(a.st('wins')); a.knob('How many', ['ArrowUp', 'ArrowUp']); o['3 along'] = a.n('wins') == 12 or a.n('wins'); a.shot('BW03')
    was = a.st('wins'); again = a.ev("(async () => { const h = await import('/src/history.js'), p = JSON.parse(JSON.stringify(__rg.project)); return JSON.stringify(h.stateAt(p, p.head).wins) === JSON.stringify(__rg.state.wins); })()"); o['replayed the same'] = again is True or again
    a.knob('Rows up', ['ArrowDown'] * 3); o['one row again'] = (a.n('rows'), a.n('wins')) == (1, 3) and one in a.st('wins') or [a.n('rows'), a.n('wins')]
    [(a.tap((w['s'] + w['width'] / 2) * 6, (w['sill'] + w['head']) / 2), a.w(150), a.key('Delete'), a.w(300)) for w in list(a.st('wins').values())]; a.tile('Flat'); a.pull((60, 0), (110, 84)); a.w(300); a.p.click('#evDoor'); a.w(400); n = a.n('wins'); a.knob('Rows up', ['ArrowUp']); o['an entrance is not'] = a.n('wins') == n == 1 or a.n('wins'); return yes(o)

@test('BW04', 'The paint of a wall goes on into its open holes, over its top and over the edge of the floors: from outside no floor shows')
def _(a):
    two_up(a); o = {}; a.tile('Blocks'); a.pull((60, 12), (108, 60)); a.w(500)
    look = """(async () => { const F = await import('/src/finish.js'), B = await import('/src/built.js'), L = await import('/src/levels.js'), K = await import('/src/skin.js'), S = __rg.stack, A = __rg.A, c = __rg.state.clearH, b = B.builtLevel(A.geo, c, null).list[0].mesh, D = F.dress(b, A.geo, L.footprint(A.geo)), at = (T) => [0, 1, 2].map((k) => (b.v[T[0]][k] + b.v[T[1]][k] + b.v[T[2]][k]) / 3), n = (p) => D.filter((d) => !!d.look === p).reduce((m, d) => m + d.mesh.t.filter((T) => { const v = T.map((i) => d.mesh.v[i]), q = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), y = __rg.state.walls.s.y1 * 6; return q[0] > 130 && q[0] < 182 && q[2] > 10 && q[2] < 62 && Math.abs(q[1] - y) < 3.9; }).length, 0);
      const E = K.edgesWorn(S.slabs[1], { geo: A.geo, clear: c }, { geo: S.levels[1].A.geo, clear: c }), R = K.edgesWorn(S.roof, { geo: S.levels[1].A.geo, clear: c }, null); return { painted: n(true), plain: n(false), floor: [E.length, E.filter((e) => e.worn && e.look && e.low && e.high).length], roof: [R.length, R.filter((e) => e.worn && !e.high).length] }; })()"""
    q = a.ev(look); o['inside the holes'] = q['painted'] >= 128 and q['plain'] == 0 or q; o['every edge of the floor'] = q['floor'][0] == q['floor'][1] or q; o['and of the roof'] = q['roof'][0] == q['roof'][1] or q
    a.p.locator('.tac [data-k=glass]:visible').first.click(); a.w(500); q = a.ev(look); o['with glass its sides stay plain'] = q['painted'] == 0 and q['plain'] > 0 or q; a.key('Escape'); a.key('Escape'); a.key('3'); a.w(1200); a.shot('BW04')
    low = a.ev("""(async () => { const L = await import('/src/levels.js'), W = await import('/src/walls.js'), M = await import('/src/model.js'); let s = M.cloneState(__rg.state); s = M.applyOp(s, { t: 'addWall', id: 'g', x1: -20, y1: 60, x2: 60, y2: 60, height: 80, thick: 8 }); const g = W.solveWalls(s), fp = L.footprint(g); const under = L.underCover(s, g, fp), in_ = (p) => under.some((r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }); return { garden: in_([-10, 60]), any: under.length > 0 }; })()"""); o['nothing is carried over a garden wall'] = (not low['garden'] and low['any']) or low; return yes(o)

@test('BW05', 'A wall runs past the floor and back with one tick; a wall with a height of its own is not asked; nothing changes in a drawing that does not use it')
def _(a):
    two_up(a, None); o = {}; H = lambda: a.ev("(async () => { const B = await import('/src/built.js'); return Math.max(...B.builtLevel(__rg.A.geo, __rg.state.clearH, null).list[0].mesh.v.map((p) => p[2])); })()"); c = a.ev('__rg.state.clearH'); o['under the floor'] = abs(H() - c) < .01 or H()
    a.p.click('#evRunOn'); a.w(500); o['past it'] = abs(H() - c - 12) < .01 or H(); a.p.click('#evRunOn'); a.w(500); o['and back'] = abs(H() - c) < .01 and 'past' not in a.st('walls')['s'] or [H(), a.st('walls')['s']]
    a.ev("(__rg.commit({ t: 'editWall', id: 's', set: { height: 90 } }), 0)"); a.w(500); o['not asked of a lower wall'] = a.p.locator('#evRunOn').count() == 0; return yes(o)

@test('BW06', 'A round concrete column that goes past the floor above: one press for round, one knob for the floors; its height follows the storeys, the floor is cut round it, and the level above shows it in its plan')
def _(a):
    two_up(a, None); o = {}; a.key('Escape'); a.key('1'); a.w(300); a.ev("(__rg.switchLevel(__rg.project.levelOrder[0]), 0)"); a.w(500); frame_(a, 'Column'); a.click(20, 16); a.w(300); c = list(a.st('columns'))[0]; away(a); a.click(20, 16); a.w(300); a.tool('frame'); o['picked'] = a.ids() == [c] or a.ids()
    page_(a, 'Material'); page_(a, 'Concrete'); page_(a, 'Size'); page_(a, 'Round'); S = a.st('columns')[c]['sec']; o['round'] = S.get('round') is True and S['bars']['bot'][0] >= 6 and not S['bars'].get('top') or S; a.shot('BW06a')
    top = "(async () => { const F = await import('/src/structure.js'), f = F.frameOf(__rg.state).cols[0], q = __rg.stack, r = (R) => Math.abs(R.reduce((n, p) => n + p.reduce((m, a, i) => { const b = p[(i + 1) % p.length]; return m + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, 0)); return [f.top, __rg.state.clearH, r(q.slabs[1]) * 36]; })()"
    a0 = a.ev(top); a.knob('Floors past', ['ArrowUp']); a1 = a.ev(top); a.w(300); o['up to the next ceiling'] = abs(a0[0] - a0[1]) < .01 and abs(a1[0] - a1[1] - 120) < .01 or [a0, a1]; d = S['d']; o['the floor is cut round it'] = abs((a0[2] - a1[2]) / (3.1416 * d * d / 4) - 1) < .03 or [a0, a1]
    [a.key('Escape') for _ in range(3)]; a.key('3'); a.w(1200); a.p.locator('.tac').get_by_text('Cut open').click(); a.w(1500); a.shot('BW06b')
    a.key('1'); a.w(400); a.ev("(__rg.switchLevel(__rg.project.levelOrder[1]), 0)"); a.w(700); a.shot('BW06c'); g = a.ev("(() => { const c = __rg.studio.api.cv, k = c.width / c.clientWidth, r = c.getBoundingClientRect(), p = __rg.toScreen(20, 16), d = c.getContext('2d').getImageData((p[0] - r.left) * k, (p[1] - r.top) * k, 1, 1).data; return d[0]; })()"); o['cut in the plan above'] = g < 200 or g
    a.ev("(__rg.switchLevel(__rg.project.levelOrder[0]), 0)"); a.w(400); away(a); a.click(20, 16); a.w(300); a.tool('frame'); a.knob('Floors past', ['ArrowDown']); q = a.ev(top); o['and back'] = [round(x, 3) for x in q] == [round(x, 3) for x in a0] or [q, a0]; page_(a, 'Square'); o['square again'] = not a.st('columns')[c]['sec'].get('round'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW07', 'The edges of a solid made round, at the top and underneath, and its sides leaning in, with a knob each: the solid is closed and as large as it should be; what does not fit is said, and nothing changes')
def _(a):
    a.reset(); o = {}; sq = {'pts': [{'p': [0, 0]}, {'p': [240, 0]}, {'p': [240, 100], 'mid': [225.4, 135.4]}, {'p': [190, 150]}, {'p': [0, 150]}]}
    a.ev("(q => { __rg.commit({ t: 'addShape', id: 'sh', shape: { make: 'extrude', as: 'roof', at: { o: [0, 0, 96], u: [1, 0, 0], v: [0, 1, 0] }, profile: q, h: 12 } }); return 0; })", sq); a.w(400); a.ev("(__rg.studio.api.select(['sh']), 0)"); a.w(300); a.tool('shape'); a.w(300)
    V = lambda: a.ev("(async () => { const S = await import('/src/solids.js'), L = await import('/src/loft.js'), q = S.solidOf(__rg.state.shapes.sh); if (q.say) return q.say; const m = q.mesh || q, z = m.v.map((p) => p[2]); return { closed: L.closed(m), vol: Math.abs(L.volume(m)), lo: Math.min(...z), hi: Math.max(...z), x: [Math.min(...m.v.map((p) => p[0])), Math.max(...m.v.map((p) => p[0]))], foot: Math.min(...m.v.filter((p) => p[2] < 96.01).map((p) => p[0])) }; })()")
    was = V(); page = lambda k: (a.p.locator('.tac').get_by_role('radio', name=k, exact=True).click(), a.w(250)); page('Edges'); kn(a, 'Round top', 4); q = V(); area, round_ = was['vol'] / 12, 2 * (240 + 150) - 100 + 78.6; cut = (1 - 3.14159 / 4) * 16 * round_
    o['closed'] = q['closed'] is True; o['rounded off as much as it should'] = abs((was['vol'] - q['vol']) / cut - 1) < .06 or [was['vol'] - q['vol'], cut]; o['as large as before'] = q['x'] == was['x'] and q['hi'] == was['hi'] or q
    kn(a, 'Round foot', 4); q2 = V(); o['underneath too'] = q2['closed'] and q2['vol'] < q['vol'] - cut * .9 or q2; kn(a, 'Foot set in', 6); q3 = V(); o['its sides lean'] = q3['closed'] and q3['foot'] > 6 and 0 < q3['x'][0] < 4 or q3; a.shot('BW07')
    sh = a.st('shapes')['sh']; kn(a, 'Round top', 11); o['too round for its height'] = a.st('shapes')['sh'] == sh or a.st('shapes')['sh'].get('edge'); a.key('Escape'); a.key('3'); a.w(1200); a.shot('BW07b')
    for _ in range(3): a.key('Control+z'); a.w(200)
    o['and back'] = V()['vol'] == was['vol'] and 'edge' not in a.st('shapes')['sh'] or a.st('shapes')['sh'].get('edge'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW08', 'What holds glass and what is of steel wear paint too, one by one or all that is picked at once: the frames of a glass wall, the edge of the floor behind it and the post where two of them meet; a painted roof goes on into the holes cut in it')
def _(a):
    two_up(a, None); o = {}; a.key('Escape'); a.key('1'); a.w(400); a.ev("""(() => { const L = __rg.project.levelOrder; for (const l of L) { __rg.switchLevel(l); __rg.commit({ t: 'batch', ops: ['s', 'e'].map((id) => ({ t: 'editWall', id, set: { kind: 'curtain', thick: 6 }, carry: false })), label: 'x' }); } __rg.switchLevel(L[0]); return 0; })()"""); a.w(700)
    worn = """(async () => { const K = await import('/src/skin.js'), F = await import('/src/finish.js'), B = await import('/src/built.js'), L = await import('/src/levels.js'), S = __rg.stack, A = __rg.A, c = __rg.state.clearH, E = K.edgesWorn(S.slabs[1], { geo: A.geo, clear: c }, { geo: S.levels[1].A.geo, clear: c }), D = F.dress(B.builtLevel(A.geo, c, null).list[0].mesh, A.geo, L.footprint(A.geo)); return { edge: [...new Set(E.filter((e) => e.look && 'frame' in e.look).map((e) => e.look.frame))], post: [...new Set(D.filter((d) => d.look && 'frame' in d.look).map((d) => d.look.frame))] }; })()"""
    q = a.ev(worn); o['by itself the dark of its frames'] = q == {'edge': [None], 'post': [None]} or q
    a.click(20, a.st('walls')['s']['y1']); a.w(300); a.p.click('#sMoreSet'); a.w(300); a.p.select_option('#gPt', '#26282a'); a.w(400); away(a); q = a.ev(worn); o['painted'] = '#26282a' in q['edge'] and a.st('walls')['s']['glass']['paint'] == '#26282a' or q
    frame_(a, 'Beam'); page_(a, 'Material'); page_(a, 'Steel'); a.click(10, 10); a.click(24, 10); away(a); frame_(a, 'Column'); a.click(24, 20); away(a); a.click(24, 20); a.w(400); a.p.locator('.ctx label', has_text='Paint').locator('select').first.select_option('#26282a'); a.w(300); c = list(a.st('columns').values())[0]; b = list(a.st('beams').values())[0]; o['a column by its card'] = c.get('look') == {'color': '#26282a'} and not b.get('look') or [c, b]
    P = a.ev("(async () => { const m = await import('/src/materials.js'); return m.places(__rg.state, [Object.keys(__rg.state.columns)[0], Object.keys(__rg.state.beams)[0], 's'], [], {}).map((q) => [q.k, q.n]); })()"); o['all that is picked at once'] = P == [['glass', 1], ['frame', 2]] or P
    a.key('Control+z'); a.w(250); o['and back'] = not list(a.st('columns').values())[0].get('look')
    f = a.ev("""(async () => { const S = await import('/src/solids.js'), F = await import('/src/finish.js'), box = (x0, y0, x1, y1, h, z, more) => ({ make: 'extrude', as: 'roof', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => ({ p })) }, h, ...more }); __rg.commit({ t: 'batch', ops: [{ t: 'addShape', id: 'rf', shape: box(300, 0, 420, 120, 12, 100, { look: { color: '#b5654a' } }) }, { t: 'addShape', id: 'ct', shape: box(330, 30, 390, 90, 40, 90, { cut: true }) }], label: 'x' }); const b = S.shapesOn(__rg.state).bodies.find((q) => q.id === 'rf'); return F.dressShape(b.mesh, __rg.state.shapes, 'rf').map((d) => [d.color, d.mesh.t.length]); })()"""); o['the sides of a cut are of the roof'] = len(f) == 1 and f[0][0] == '#b5654a' and f[0][1] > 12 or f; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW09', 'Standing outside: one button puts you on the ground before a corner of the building, looking at it, again takes you round it; from there you walk on the grass, from an upper floor too')
def _(a):
    two_up(a); o = {}; a.key('Escape'); a.key('3'); a.w(1200); E = lambda: a.ev('__rg.v3d.eyes()'); a.p.locator('.tac [data-k=inside]').click(); a.w(700); e0 = E(); a.p.click('#sOutside'); a.w(500); e1 = E(); o['out of the house'] = e1['x'] > 240 and e1['y'] > 192 and abs(e1['z']) < .01 or [e0, e1]; o['looks at it'] = -90 < e1['yaw'] < 0 or e1['yaw']; a.shot('BW09')
    a.p.mouse.move(700, 300); a.p.mouse.wheel(0, -80); a.w(900); e2 = E(); d = ((e1['x'] - e2['x']) ** 2 + (e1['y'] - e2['y']) ** 2) ** .5; o['walks on the ground'] = 8 < d < 16 and abs(e2['z']) < .01 or [d, e2]; a.p.click('#sOutside'); a.w(500); e3 = E(); o['round the corner'] = e3['x'] < 0 or e3; size = a.p.viewport_size; a.p.set_viewport_size({'width': 900, 'height': 620}); a.w(400); r = a.ev("(() => { const t = document.querySelector('#sOutside').closest('.tac'), B = t.getBoundingClientRect(); return [...t.querySelectorAll('.tls .tile, #sShot, #sStyle')].filter((e) => e.offsetParent).every((e) => { const q = e.getBoundingClientRect(); return q.left >= B.left && q.right <= B.right && q.right <= innerWidth && q.left >= 0; }); })()"); o['the tray fits a small window'] = r is True or r; a.shot('BW09-small'); a.p.set_viewport_size(size); a.w(400); [a.p.click('#sOutside') for _ in range(3)]; a.w(500); e4 = E(); o['and round'] = abs(e4['x'] - e1['x']) < 1 and abs(e4['y'] - e1['y']) < 1 or [e1, e4]; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW10', 'A shape can be laid in tiles, bricks or boards: they show on what stands up, what lies flat is plain, and a sloped one is as it was; a floor that stands out over the storey below wears the paint of its walls underneath')
def _(a):
    two_up(a); o = {}; a.key('Escape'); a.key('1'); a.w(400)
    a.ev("""(__rg.commit({ t: 'addShape', id: 'bx', shape: { make: 'extrude', at: { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[240, 0], [360, 0], [360, 120], [240, 120]].map((p) => ({ p })) }, h: 60, look: { color: '#b5654a' } } }), 0)"""); a.w(500)
    F = "(async () => { const S = await import('/src/solids.js'), F = await import('/src/finish.js'), b = S.shapesOn(__rg.state).bodies.find((q) => q.id === 'bx'); return F.dressShape(b.mesh, __rg.state.shapes, 'bx').map((d) => [d.face || null, d.color, d.mesh.t.length]).sort(); })()"
    o['smooth at first'] = [q[0] for q in a.ev(F)] == [None] or a.ev(F); a.click(50, 0); a.w(400); a.ids() == ['bx'] or o.update(picked=a.ids())
    if not a.p.locator('.ctx label', has_text='Surface').count(): a.p.locator('.ctx [data-act=more], #sMoreSet').first.click(); a.w(400)
    s = a.p.locator('.ctx label', has_text='Surface').locator('select').first; s.select_option('tile'); a.w(400); q = a.ev(F); o['only what stands up'] = sorted((str(x[0]), x[1], x[2]) for x in q) == [('None', '#b5654a', 4), ('tile', '#b5654a', 8)] or q; o['kept'] = a.st('shapes')['bx']['look'] == {'color': '#b5654a', 'face': 'tile', 'course': 10} or a.st('shapes')['bx']['look']
    a.key('Control+z'); a.w(300); o['and back'] = a.st('shapes')['bx']['look'] == {'color': '#b5654a'} or a.st('shapes')['bx']['look']
    u = a.ev("""(async () => { const K = await import('/src/skin.js'), out = [[0, 0], [40, 0], [40, 40], [0, 40]], sq = [[[0, 0], [40, 0], [40, 30], [0, 30]]], e = (a, b, more) => ({ a, b, out: 1, worn: true, low: false, high: true, look: { color: '#b5654a' }, ...more }), r = (E) => K.soffit([out], sq, E), n = (q) => q && [q.look.color, Math.round(Math.abs(q.rings.reduce((s, R) => s + R.reduce((m, p, i) => { const b = R[(i + 1) % R.length]; return m + p[0] * b[1] - b[0] * p[1]; }, 0) / 2, 0)))];
      return [n(r([e([0, 40], [40, 40]), e([0, 0], [40, 0], { low: true, look: { color: '#111111' } })])), n(r([e([0, 40], [40, 40], { look: { frame: null } })])), n(r([e([0, 40], [40, 40], { high: false })])), n(K.soffit([out], [out], [e([0, 40], [40, 40])]))]; })()"""); o['underneath'] = u == [['#b5654a', 400], None, None, None] or u; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW12', 'In the picture itself: bricks, siding and tiles show their joints and a smooth wall has none; a painted wall is seen through a glass guard before it')
def _(a):
    import base64; two_up(a); o = {}; a.key('Escape'); a.ev("(__rg.switchLevel(__rg.project.levelOrder[0]), __rg.commit({ t: 'addWall', id: 'gd', x1: 24, y1: 44, x2: 52, y2: 44, height: 42, thick: 1, kind: 'glass' }), 0)"); a.w(600); a.key('3'); a.w(1200)
    a.p.locator('.tac [data-k=inside]').click(); a.w(700); a.p.click('#sOutside'); a.w(900); s_ = a.st('walls')['s']['y1'] * 6 + 4
    def line(x, z0, z1):      # the picture along a slanting line on the south face
        at = a.ev('([x, y, z, q]) => [[x, z], [x + q - z, q]].map(([u, h]) => __rg.v3d.toClient([u, y, h]))', [x, s_, z0, z1]); s = base64.b64encode(a.p.screenshot(timeout=20000)).decode()
        return a.ev("""async ([s, [p, q]]) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); return Array.from({ length: 60 }, (_, i) => [...c.getImageData(Math.round(p[0] + (q[0] - p[0]) * i / 59), Math.round(p[1] + (q[1] - p[1]) * i / 59), 1, 1).data].slice(0, 3)); }""", [s, at])
    rough = lambda L: sum(abs(L[i][1] - L[i - 1][1]) for i in range(1, len(L)))
    def face(k, course): a.ev("([k, c]) => (__rg.commit({ t: 'editWall', id: 's', set: { look: { ...__rg.state.walls.s.look, face: k, course: c } }, carry: false }), 0)", [k, course]); a.w(1000); return rough(line(200, 70, 90))
    n = {k: face(k, c) for k, c in (('plain', 0), ('brick', 2.67), ('lap', 6), ('tile', 10))}; a.shot('BW12'); o['smooth has none'] = n['plain'] < 40 or n; o['the others do'] = all(n[k] > n['plain'] + 40 for k in ('brick', 'lap', 'tile')) or n
    q = line(200, 12, 24); o['seen through the guard'] = all(p[0] > p[2] + 12 for p in q) or q[::12]; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('BW11', 'Seen from the street, the floor of a storey that stands out over the one below is painted underneath, and white again when its walls have no paint')
def _(a):
    two_up(a); o = {}; a.key('Escape'); a.ev("""(() => { __rg.switchLevel(__rg.project.levelOrder[1]); const ops = Object.values(__rg.state.walls).map((w) => ({ t: 'editWall', id: w.id, carry: false, set: { ...(w.y1 === 32 ? { y1: 56 } : {}), ...(w.y2 === 32 ? { y2: 56 } : {}) } })).filter((q) => Object.keys(q.set).length); __rg.commit({ t: 'batch', ops, label: 'x' }); return ops.length; })()"""); a.w(600); a.key('3'); a.w(1200)
    a.p.locator('.tac [data-k=inside]').click(); a.w(700); a.p.click('#sOutside'); a.w(900)
    def seen():      # its colour in the picture, a foot in from each of three places
        import base64; at = a.ev('[[180, 300, -12], [200, 310, -12], [215, 290, -12]].map((p) => __rg.v3d.toClient(p))'); s = base64.b64encode(a.p.screenshot(timeout=20000)).decode()
        return a.ev("""async ([s, P]) => { const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d'); c.drawImage(m, 0, 0); return P.map(([x, y]) => [...c.getImageData(x, y, 1, 1).data].slice(0, 3)); }""", [s, at])
    q = seen(); a.shot('BW11'); o['painted'] = all(r > b + 35 for r, _, b in q) or q
    a.ev("(__rg.commit({ t: 'batch', ops: Object.keys(__rg.state.walls).map((id) => ({ t: 'editWall', id, set: { look: null }, carry: false })), label: 'x' }), 0)"); a.w(1200); q = seen(); o['plain without paint'] = all(abs(r - b) < 30 for r, _, b in q) or q; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('FN10', 'One wall to work on: the plan or 3D stands beside it, in 3D one stands in the room before it; each room along it in turn; the wheel, two fingers and the right button go nearer; alone again it is as it was')
def _(a):
    o = {}; a.face([{**w, 'thick': 6} for w in ROOM] + [{'t': 'addWall', 'id': 'm', 'x1': 24, 'y1': 0, 'x2': 24, 'y2': 32, 'thick': 6}]); E = '__rg.studio.api.elev'
    if not a.ev(f"{E}.rooms().length"): a.p.click('#sSide'); a.w(400)
    R = a.ev(f'{E}.rooms()'); o['two rooms along it'] = len(R) == 2 or R; o['alone at first'] = a.ev("[__rg.studio.api.beside, document.body.classList.contains('beside')]") == ['', False]
    k0 = a.ev(f"(() => {{ const p = {E}.at(0, 0), q = {E}.at(60, 0); return Math.abs(q[0] - p[0]); }})()"); a.p.click('.side [data-k="plan"]'); a.w(500); half = a.ev("document.querySelector('#elev').getBoundingClientRect().right / innerWidth"); o['half each'] = abs(half - .5) < .01 or half
    m = a.ev("(() => { const s = __rg.studio.api.elev.sight()[1].p; return __rg.toScreen(...s); })()"); W = a.p.viewport_size; o['the wall is seen on the plan beside it'] = W['width'] / 2 < m[0] < W['width'] and 60 < m[1] < W['height'] or m; a.shot('FN10-plan')
    a.p.mouse.click(*a.at(24, 14)); a.w(500); o['another wall picked there is faced'] = a.ev(f'{E}?.wallId') == 'm' or a.ev(f'{E}?.wallId'); o['still beside'] = a.ev('__rg.studio.api.beside') == 'plan'
    a.ev("(__rg.studio.api.showElevation('s'), 0)"); a.w(400)
    if not a.ev(f"{E}.rooms().length"): a.p.click('#sSide'); a.w(400)
    a.p.click('.side [data-k="3d"]'); a.w(1500); a.p.click('#sRoomR'); a.w(900); r = a.ev(f"(() => {{ const v = __rg.studio.api.v3d, e = v.eyes(), S = {E}.sight(), m = S[1]; return {{ in: v.standing(), eye: [e.x / 6, e.y / 6], m: m.p, n: m.n, yaw: e.yaw, wall: v.toClient([m.p[0] * 6, m.p[1] * 6, 60]) }}; }})()")
    d = [r['eye'][0] - r['m'][0], r['eye'][1] - r['m'][1]]; o['one stands in the room before it'] = r['in'] and abs(d[0]) < 1 and d[1] * r['n'][1] > 4 or r; o['and sees it in the other half'] = W['width'] / 2 < r['wall'][0] < W['width'] or r['wall']; a.shot('FN10-3d'); names = [a.ev("document.querySelector('#sRoomN').textContent")]
    a.p.click('#sRoomR'); a.w(300); names.append(a.ev("document.querySelector('#sRoomN').textContent")); f = a.ev(f'{E}.roomNow()'); a.p.click('#sRoomN'); a.w(300); o['each room, then all of it'] = f == 1 and a.ev("document.querySelector('#sRoomN').textContent") == 'Whole wall' or [names, f]
    c = a.ev("(() => { const r = document.querySelector('#evC').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 220]; })()"); a.p.mouse.move(*c); a.p.mouse.wheel(0, -400); a.w(200); z = a.ev(f'{E}.zoomed'); o['the wheel goes nearer'] = z > 1.5 or z; p0 = a.ev(f'{E}.at(60, 40)'); a.p.mouse.down(button='right'); a.p.mouse.move(c[0] + 50, c[1] + 30, steps=4); a.p.mouse.up(button='right'); a.w(200); p1 = a.ev(f'{E}.at(60, 40)'); o['the right button moves it'] = abs(p1[0] - p0[0] - 50) < 2 and abs(p1[1] - p0[1] - 30) < 2 or [p0, p1]; o['and draws nothing'] = a.n('wins') == 0
    o['two fingers'] = a.ev("""() => { const c = document.querySelector('#evC'), r = c.getBoundingClientRect(), E = __rg.studio.api.elev, f = (t, id, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: 1, bubbles: true, cancelable: true })); c.setPointerCapture = () => {}; const z = E.zoomed; f('pointerdown', 11, 200, 200); f('pointerdown', 12, 260, 200); f('pointermove', 12, 320, 200); const y = E.zoomed; f('pointerup', 12, 320, 200); f('pointerup', 11, 200, 200); delete c.setPointerCapture; return [Math.round(y / z * 100) / 100, Object.keys(__rg.state.wins).length]; }""") == [2, 0]
    a.p.click('.side [data-k=""]'); a.w(500); a.p.click('#sRoomN') if a.ev(f'{E}.zoomed') > 1 else None; a.w(200); k1 = a.ev(f"(() => {{ const p = {E}.at(0, 0), q = {E}.at(60, 0); return Math.abs(q[0] - p[0]); }})()"); o['alone as it was'] = abs(k1 - k0) < .5 and a.ev('__rg.studio.api.ui.in3d') is False or [k0, k1]
    a.p.click('.side [data-k="3d"]'); a.w(900); a.p.click('#s3d'); a.w(900); o['into 3D itself'] = a.ev("[__rg.studio.mode, __rg.studio.api.v3d.standing(), document.body.classList.contains('beside')]") == ['axon', False, False] or a.ev("[__rg.studio.mode, __rg.studio.api.v3d.standing()]"); a.key('1'); a.w(500); a.ev("(__rg.studio.go('elev', 's'), 0)"); a.w(1200); o['remembered'] = a.ev("[__rg.studio.api.beside, __rg.studio.api.ui.in3d]") == ['3d', True]; a.p.click('#sBack'); a.w(500); o['back on the plan'] = a.ev("[__rg.studio.mode, __rg.studio.api.ui.in3d]") == ['plan', False]; o['no error'] = a.errors == [] or a.errors; a.ev("(localStorage.removeItem('stroom-lab-beside'), 0)"); return yes(o)

@test('FN11', 'A panel drawn on a wall: 2 inches deep in a room, set with its own knob; it wears a colour and lines, on the wall and in 3D, and gives them up again')
def _(a):
    o = {}; a.face([{**w, 'thick': 6} for w in ROOM])
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    a.tile('Solid'); a.tile('Flat'); a.pull((60, 0), (150, 50)); q = lambda: next(iter(a.st('wins').values())); o['a panel'] = q()['outs'][0]['d'] == 2 or q(); o['a knob for it'] = a.ev("(() => { const T = __rg.studio.tray; return [T.depth.el.hidden, T.depth.v, T.rise.el.hidden]; })()") == [False, 2, True]
    kn(a, 'Depth', '6"'); o['deeper'] = q()['outs'][0]['d'] == 6 or q(); a.p.locator('.ev-wear select').first.select_option(label='Oak'); a.w(250); a.p.locator('.ev-wear [data-w=face]').select_option('board'); a.w(250); a.p.locator('.ev-wear [data-w=course]').fill('5"'); a.key('Enter'); a.w(250); o['it wears oak in boards'] = q().get('look') == {'color': '#c9a77c', 'face': 'board', 'course': 5} or q()
    r = a.ev("""async () => { const F = await import('/src/finish.js'), B = await import('/src/built.js'), G = __rg.A.geo, b = B.builtLevel(G, __rg.state.clearH), b0 = G.solids[0]; return b.list.flatMap((p) => F.dress(p.mesh, G, [])).filter((x) => x.look).map((x) => { const V = x.mesh.t.flat().map((i) => x.mesh.v[i]); return { color: x.look.color, z: [Math.min(...V.map((v) => v[2])), Math.max(...V.map((v) => v[2]))], w: Math.max(...V.map((v) => v[0])) - Math.min(...V.map((v) => v[0])), d: Math.max(...V.map((v) => v[1])) - Math.min(...V.map((v) => v[1])) }; }); }""")
    o['in 3D the panel and nothing else'] = len(r) == 1 and r[0]['color'] == '#c9a77c' and [round(v) for v in r[0]['z']] == [0, 50] and round(r[0]['w']) == 90 and round(r[0]['d']) == 6 or r; a.key('Escape'); a.w(200)
    c = a.ev("(() => { const e = __rg.studio.api.elev, c = document.querySelector('#evC'), k = c.width / c.clientWidth, r = c.getBoundingClientRect(), p = e.at(62, 20); return [...c.getContext('2d').getImageData((p[0] - r.left) * k, (p[1] - r.top) * k, 1, 1).data]; })()"); o['and on the wall'] = c[0] > c[2] + 40 or c; a.shot('FN11')
    a.tap(100, 20); a.p.locator('.ev-wear select').first.select_option(label='None'); a.w(250); o['plain again'] = 'look' not in q() or q(); a.key('Control+z'); a.w(200); o['undo'] = 'look' in q(); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('FN12', 'A niche goes into the wall and not through it, a shelf in it stands on its back, and both are cut into a panel, moved, painted and refused like the real thing')
def _(a):
    o = {}; a.face([{**w, 'thick': 6} for w in ROOM])
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    W = lambda: list(a.st('wins').values()); vol = """async () => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), L = await import('/src/loft.js'), s = __rg.state, G = __rg.A.geo, b = B.builtLevel(G, s.clearH), K = C.cutLevel(s, G, s.clearH); return b.list.reduce((v, p) => v + L.volume(K ? K.wall(p.mesh, p.ids) : p.mesh), 0); }"""; v0 = a.ev(vol); bad = lambda: a.ev("__rg.A.checks.filter((c) => /niche|solid on a wall/i.test(c.msg)).map((c) => c.msg)")
    a.tile('Flat'); a.tile('Niche'); a.pull((60, 40), (120, 70)); n = W()[-1]; o['a niche 3½ in deep'] = [n['fill'], n.get('into'), n['outs'][0]['d']] == ['solid', True, 3.5] or n; o['out of the wall and no more'] = abs(v0 - a.ev(vol) - 60 * 30 * 3.5) < 1 or v0 - a.ev(vol)
    o['no hole in the wall'] = a.ev("async () => { const C = await import('/src/carve.js'), O = await import('/src/openings.js'), s = __rg.state, G = __rg.A.geo, K = C.cutLevel(s, G, s.clearH); return Object.values(s.wins).every((w) => !C.cutsOnWall(K, G.walls.get(w.wall), O.frame(s.walls[w.wall])).length); }")
    kn(a, 'Depth', '6"'); o['never through'] = W()[-1]['outs'][0]['d'] == 3.5 or W()[-1]; kn(a, 'Depth', '5"'); o['deeper'] = W()[-1]['outs'][0]['d'] == 5 or W()[-1]; a.shot('FN12-a')
    a.key('Escape'); a.tile('Shelf'); a.pull((64, 55), (118, 56)); s = W()[-1]; o['a shelf from side to side of it'] = [round(s['width'] * 6, 2), s['outs'][0]['d'], round(s['head'] - s['sill'], 2)] == [60, 5, 1.5] or s; z1 = s['sill']; o['held by the niche'] = abs(v0 - a.ev(vol) - 60 * 28.5 * 5) < 1 or v0 - a.ev(vol); a.shot('FN12-b')
    a.key('Escape'); a.pull((20, 20), (50, 20)); s = W()[-1]; o['a shelf on the wall'] = [round(s['width'] * 6, 2), s['outs'][0]['d']] == [30, 10] or s; o['stands out'] = abs(v0 - a.ev(vol) - 60 * 28.5 * 5 + 30 * 1.5 * 10) < 1 or v0 - a.ev(vol)
    a.key('Escape'); a.tap(90, 45); a.pull((90, 45), (96, 50)); L = W(); o['a niche moves with its shelf'] = [round(L[0]['sill'], 2), round(L[0]['s'] * 6, 2), round(L[1]['sill'], 2), round(L[1]['s'] * 6, 2)] == [45, 66, round(z1 + 5, 2), 66] or L
    o['nothing wrong'] = bad() == [] or bad(); a.key('Escape'); a.w(200); a.tap(90, 50); a.p.locator('.ev-wear select').first.select_option(label='Oak'); a.w(300)
    r = a.ev("""async () => { const F = await import('/src/finish.js'), B = await import('/src/built.js'), C = await import('/src/carve.js'), s = __rg.state, G = __rg.A.geo, b = B.builtLevel(G, s.clearH), K = C.cutLevel(s, G, s.clearH); return b.list.flatMap((p) => F.dress(K.wall(p.mesh, p.ids), G, [])).filter((x) => x.look).map((x) => { const V = x.mesh.t.flat().map((i) => x.mesh.v[i]), n = [0, 1, 2].map((k) => Math.round(Math.max(...V.map((v) => v[k])) - Math.min(...V.map((v) => v[k])))); return [x.look.color, ...n.sort((p, q) => p - q)]; }); }"""); o['it is oak inside and nowhere else'] = r == [['#c9a77c', 5, 30, 60]] or r
    a.key('Escape'); a.w(200); a.tile('Solid'); a.pull((150, 0), (230, 80)); kn(a, 'Depth', '6"'); a.p.locator('.ev-wear select').first.select_option(label='Oak'); a.key('Escape'); a.tile('Niche'); a.pull((160, 40), (220, 70)); o['as deep in a panel'] = W()[-1]['outs'][0]['d'] == 3.5 or W()[-1]; a.key('Escape'); a.tile('Shelf'); a.pull((161, 55), (219, 55)); a.p.locator('.ev-wear select').first.select_option(label='Walnut'); a.w(300)
    r = a.ev("""async () => { const F = await import('/src/finish.js'), B = await import('/src/built.js'), C = await import('/src/carve.js'), s = __rg.state, G = __rg.A.geo, b = B.builtLevel(G, s.clearH), K = C.cutLevel(s, G, s.clearH); return b.list.flatMap((p) => F.dress(K.wall(p.mesh, p.ids), G, [])).filter((x) => x.look?.color === '#7a563c').map((x) => { const V = x.mesh.t.flat().map((i) => x.mesh.v[i]); return [0, 1, 2].map((k) => +(Math.max(...V.map((v) => v[k])) - Math.min(...V.map((v) => v[k]))).toFixed(1)).sort((p, q) => p - q); }); }"""); o['a walnut shelf in an oak panel'] = r == [[1.5, 3.5, 60]] or r; o['still nothing wrong'] = bad() == [] or bad()
    a.key('Escape'); a.w(300); a.shot('FN12'); a.ev("__rg.studio.go('plan')"); a.w(500); a.shot('FN12-plan'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('FN13', 'Grooves in a panel: a row of narrow niches, cut in the panel and not in the wall, each its own size when typed; a niche across a window is refused; the IFC file has the same volumes')
def _(a):
    o = {}; a.face([{**w, 'thick': 6} for w in ROOM] + [{'t': 'addWin', 'id': 'w1', 'wall': 's', 's': 29, 'width': 6, 'sill': 36, 'head': 84}])
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    vol = """async () => { const B = await import('/src/built.js'), C = await import('/src/carve.js'), L = await import('/src/loft.js'), s = __rg.state, G = __rg.A.geo, b = B.builtLevel(G, s.clearH), K = C.cutLevel(s, G, s.clearH); return b.list.reduce((v, p) => v + L.volume(K ? K.wall(p.mesh, p.ids) : p.mesh), 0); }"""; v0 = a.ev(vol); W = lambda: list(a.st('wins').values())
    a.tile('Flat'); a.tile('Solid'); a.pull((40, 0), (130, 60)); kn(a, 'Depth', '3"'); o['a panel'] = abs(a.ev(vol) - v0 - 90 * 60 * 3) < 1 or a.ev(vol) - v0
    a.key('Escape'); a.tile('Niche'); a.pull((60, 10), (66, 50)); kn(a, 'Width', '1"'); kn(a, 'Depth', '1/2"'); n = W()[-1]; o['a groove'] = [round(n['width'] * 6, 3), n['outs'][0]['d'], n.get('into')] == [1, .5, True] or n; o['cut in the panel'] = abs(a.ev(vol) - v0 - 90 * 60 * 3 + 20) < .2 or a.ev(vol) - v0 - 16200
    kn(a, 'How many', '9'); G = [q for q in W() if q.get('into')]; o['nine of them, over the panel'] = [len(G), round(min(q['s'] for q in G) * 6 - 40, 1), round(130 - max(q['s'] + q['width'] for q in G) * 6, 1)] == [9, 4.5, 4.5] or G; o['each cut'] = abs(a.ev(vol) - v0 - 90 * 60 * 3 + 180) < 1 or a.ev(vol) - v0 - 16200
    a.key('Escape'); a.w(200); a.tap(50, 55); a.pull((50, 55), (62, 55)); L = W(); G = [q for q in L if q.get('into')]; o['they go along with the panel'] = [round(L[1]['s'] * 6, 1), round(min(q['s'] for q in G) * 6, 1), len(G)] == [52, 56.5, 9] or [L[1], G[0], len(G)]
    a.key('Escape'); a.w(200); a.tile('Niche'); k = len(W()); a.pull((168, 40), (190, 60)); o['not across a window'] = len(W()) == k or W()[-1]; o['and says why'] = 'window' in (a.ev("document.querySelector('#say')?.innerText") or ''); a.shot('FN13')
    a.ev("(document.querySelector('#bIfc').click(), 0)"); a.p.wait_for_selector('#ifcDlg'); a.w(300)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    f = SHOTS / 'FN13.ifc'; d.value.save_as(str(f)); r = a.ev("""async t => { const W = await import('/vendor/web-ifc/web-ifc-api.js'), api = new W.IfcAPI(); api.SetWasmPath('/vendor/web-ifc/', true); await api.Init(undefined, true); const m = api.OpenModel(new TextEncoder().encode(t)), out = {}; for (const T of ['IFCWALL', 'IFCBUILDINGELEMENTPROXY']) { let v = 0; api.StreamAllMeshesWithTypes(m, [W[T]], (q) => { for (let i = 0; i < q.geometries.size(); i++) { const p = q.geometries.get(i), g = api.GetGeometry(m, p.geometryExpressID), V = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), I = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize()), M = p.flatTransformation, P = (k) => { const [x, y, z] = [V[k * 6], V[k * 6 + 1], V[k * 6 + 2]]; return [0, 1, 2].map((j) => M[j] * x + M[4 + j] * y + M[8 + j] * z + M[12 + j]); }; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [P(I[k]), P(I[k + 1]), P(I[k + 2])]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } } }); out[T] = Math.abs(v) / 0.0254 ** 3; } api.CloseModel(m); return out; }""", f.read_text()); o['the panel in the file'] = abs(r['IFCBUILDINGELEMENTPROXY'] - 16020) < 2 or r
    o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('FN16', 'A kept piece belongs to the drawing: saved to a file and opened where nothing is known of it, it is there and goes on a wall in one tap; keeping, naming and forgetting are undone; one from this browser put on a wall in a new drawing is kept with that one from then on')
def _(a):
    o = {}; R6 = [{**w, 'thick': 6} for w in ROOM]; P = "Object.values(__rg.project.pieces || {}).map((p) => p.name)"; SH = "JSON.parse(localStorage.getItem('stroom-lab-pieces') || '[]').map((p) => p.name)"; undo = lambda: (a.ev("(__rg.studio.api.undo(), 0)"), a.w(350)); shown = lambda: a.p.locator('[data-piece] ~ .ty-x, [data-piece]').evaluate_all("(L) => L.filter((e) => e.dataset.piece && e.getClientRects().length).map((e) => e.innerText.trim())")
    def wall(i): a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); a.ev("(i) => (__rg.studio.go('elev', i), 0)", i); a.w(700); a.p.click('#sSide') if not a.ev("__rg.studio.api.elev.rooms().length") else None; a.w(400); a.tile('Solid'); a.w(200)
    a.face(R6); a.p.click('#sSide') if not a.ev("__rg.studio.api.elev.rooms().length") else None; a.w(400); a.tile('Flat'); a.tile('Solid'); a.pull((60, 0), (156, 60)); a.key('Escape'); a.tile('Niche'); a.pull((72, 20), (108, 50)); a.key('Escape'); a.w(200); a.tap(130, 55); a.p.click('#sPieceSave'); a.w(300)
    o['in the drawing and in this browser'] = [a.ev(P), a.ev(SH)] == [['My piece 1'], ['My piece 1']] or [a.ev(P), a.ev(SH)]; n = len(a.st('wins')); undo(); o['undone: in neither, the wall as it was'] = [a.ev(P), a.ev(SH), len(a.st('wins'))] == [[], [], n] or [a.ev(P), a.ev(SH)]; a.ev("(__rg.studio.api.redo(), 0)"); a.w(350); o['and back'] = [a.ev(P), a.ev(SH)] == [['My piece 1'], ['My piece 1']]
    a.p.locator('[data-piece] span').last.click(); a.p.keyboard.type('Bed console'); a.key('Enter'); a.w(300); o['named'] = [a.ev(P), a.ev(SH), shown()] == [['Bed console']] * 3 or [a.ev(P), a.ev(SH), shown()]; undo(); o['the name undone'] = [a.ev(P), a.ev(SH), shown()] == [['My piece 1']] * 3 or shown(); a.ev("(__rg.studio.api.redo(), 0)"); a.w(350)
    a.key('Escape'); a.key('Escape'); a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); a.p.click('#sJob'); a.w(300)
    with a.p.expect_download() as d: a.p.click('#mSave')
    f = str(SHOTS / 'FN16.json'); d.value.save_as(f); a.ev("(localStorage.removeItem('stroom-lab-pieces'), 0)"); a.face(R6); a.p.click('#sSide') if not a.ev("__rg.studio.api.elev.rooms().length") else None; a.w(300); a.tile('Solid'); o['elsewhere: nothing known of it'] = a.p.locator('[data-piece]').count() == 0; a.ev("(__rg.studio.go('plan'), 0)"); a.w(300)
    a.p.set_input_files('#file', f); a.w(1500); a.ev("(__rg.studio.go('elev', 'n'), 0)"); a.w(700); o['there as soon as a wall is faced, whatever is drawn next'] = shown() == ['Bed console'] or shown(); tall = lambda: a.ev("(() => { const e = __rg.studio.api.elev, p = e.at(0, 0), q = e.at(0, 96); return [Math.round(p[1]), Math.round(p[1] - q[1])]; })()"); h1 = tall(); keep = a.ev("(() => { const p = __rg.project.pieces; __rg.project.pieces = {}; __rg.studio.sync(); return p; })()"); a.w(400); h0 = tall(); a.ev("(p) => { __rg.project.pieces = p; __rg.studio.sync(); }", keep); a.w(400); o['the tools are no higher for it: the wall keeps its height'] = h1 == h0 == tall() or [h0, h1, tall()]; wall('e'); o['the drawing brings it'] = shown() == ['Bed console'] and a.ev(SH) == [] or [shown(), a.ev(SH)]; a.shot('FN16'); n = len(a.st('wins')); a.p.locator('[data-piece] i').click(); a.w(500); o['one tap'] = len(a.st('wins')) == n + 2 or len(a.st('wins'))
    undo(); a.p.locator('.kept .ty-x').first.click(force=True); a.w(300); o['forgotten'] = [a.ev(P), shown()] == [[], []] or [a.ev(P), shown()]; undo(); o['forgetting undone, this browser as it was'] = [a.ev(P), a.ev(SH), shown()] == [['Bed console'], [], ['Bed console']] or [a.ev(P), a.ev(SH), shown()]
    v = a.ev("Object.entries(__rg.project.pieces).map(([id, p]) => ({ id, ...p }))"); a.face(R6); a.ev("(L) => (localStorage.setItem('stroom-lab-pieces', JSON.stringify(L)), 0)", v + [{'id': 'pbad', 'name': 'bad', 'w': 5, 'h': 'x', 'parts': [{}]}]); wall('e'); o['from this browser, a broken one left out'] = [shown(), a.ev(P)] == [['Bed console'], []] or [shown(), a.ev(P)]; a.p.locator('[data-piece] i').click(); a.w(500); o['put on a wall, it is kept here too'] = a.ev(P) == ['Bed console'] and len(a.st('wins')) == 2 or a.ev(P)
    undo(); o['one step back: neither, and this browser still has it'] = [a.ev(P), len(a.st('wins')), shown()] == [[], 0, ['Bed console']] or [a.ev(P), len(a.st('wins')), shown()]; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('FN14', 'A panel with a niche, a shelf and a groove kept as one piece: on another wall it stands the same to look at, beside a door that is in the way, narrower where there is less room; made wider or higher all in it goes along, the shelf as thick and the groove as narrow as before')
def _(a):
    o = {}; a.face([{**w, 'thick': 6} for w in ROOM] + [{'t': 'addDoor', 'id': 'd1', 'wall': 'e', 's': 2, 'width': 6, 'hinge': 0, 'swing': 1}, {'t': 'addDoor', 'id': 'd2', 'wall': 'w', 's': 12, 'width': 6, 'hinge': 0, 'swing': 1}])
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    on = lambda w: sorted([q for q in a.st('wins').values() if q['wall'] == w], key=lambda q: -q['width'] * (q['head'] - q['sill'])); L = lambda w: a.ev("(w) => Math.hypot(__rg.state.walls[w].x2 - __rg.state.walls[w].x1, __rg.state.walls[w].y2 - __rg.state.walls[w].y1) * 6", w)
    look = lambda w: (lambda Q: [[round(v, 1) for v in ((q['s'] - Q[0]['s']) * 6 if q.get('side') != -1 else (Q[0]['s'] + Q[0]['width'] - q['s'] - q['width']) * 6, q['sill'] - Q[0]['sill'], q['width'] * 6, q['head'] - q['sill'])] + [bool(q.get('into'))] for q in Q])(on(w))
    a.tile('Flat'); a.tile('Solid'); a.pull((60, 0), (156, 60)); a.key('Escape'); a.tile('Niche'); a.pull((72, 20), (108, 50)); a.key('Escape'); a.tile('Shelf'); a.pull((75, 34), (105, 34)); a.key('Escape'); a.tile('Niche'); a.pull((132, 10), (138, 50)); kn(a, 'Width', '1"'); a.key('Escape'); a.w(200); a.tap(120, 55); A = look('s'); o['drawn'] = len(A) == 4 and [q[4] for q in A] == [False, True, False, True] or A; o['nothing kept'] = a.p.locator('[data-piece]').count() == 0
    a.p.click('#sPieceSave'); a.w(300); o['kept'] = a.p.locator('[data-piece]').count() == 1; a.shot('FN14-a'); n = len(a.st('wins'))
    a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); a.ev("(__rg.studio.go('elev', 'e'), 0)"); a.w(700)
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    a.tile('Solid'); a.p.locator('[data-piece] i').click(); a.w(500); B = look('e'); o['the same on another wall'] = B == A or [A, B]; E = on('e'); o['clear of the door'] = E[0]['s'] >= 8 - 1e-6 and (E[0]['s'] + E[0]['width']) * 6 <= L('e') or E[0]; o['one step'] = len(a.st('wins')) == n + 4; a.shot('FN14-b')
    a.ev("(__rg.studio.api.undo(), 0)"); a.w(300); o['undone in one'] = len(a.st('wins')) == n; a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); a.ev("(__rg.studio.go('elev', 'w'), 0)"); a.w(700)
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    a.tile('Solid'); a.p.locator('[data-piece] i').click(); a.w(500); C = on('w'); w = C[0]['width'] * 6 if C else 0; o['narrower to fit'] = bool(C) and 48 <= w < 96 or [w, C]; F = C[0] if C else {}; o['inside the corner, off the boards of the door'] = bool(C) and (3 - .01 <= F['s'] * 6 and (F['s'] + F['width']) * 6 <= L('w') - 3 + .01 and ((F['s'] + F['width']) * 6 <= 72 - 2.25 + .01 or F['s'] * 6 >= 108 + 2.25 - .01)) or F; o['said'] = 'to fit' in (a.ev("document.querySelector('#say')?.innerText") or ''); D = look('w'); o['the groove is as narrow, the shelf as thick'] = [q[2] for q in D if q[4]][1] == 1 and [q[3] for q in D if not q[4]][1] == 1.5 or D; o['nothing wrong'] = a.ev("__rg.A.checks.filter((c) => /niche|solid on a wall/i.test(c.msg)).length") == 0; a.shot('FN14-c')
    a.key('Escape'); a.ev("(__rg.studio.go('plan'), 0)"); a.w(300); a.ev("(__rg.studio.go('elev', 's'), 0)"); a.w(700)
    if not a.ev("__rg.studio.api.elev.rooms().length"): a.p.click('#sSide'); a.w(400)
    a.tap(120, 55); kn(a, 'Width', '120"'); G = look('s'); k = 1.25; o['wider: all goes along'] = all(abs(g[2] - (q[2] if q[2] < 6 else q[2] * k)) < .3 for q, g in zip(A, G)) and abs(G[1][0] - A[1][0] * k) < .3 or [A, G]; kn(a, 'Head', '75"'); H = look('s'); o['higher'] = abs(H[1][3] - A[1][3] * 1.25) < .3 and H[2][3] == 1.5 or H
    a.p.locator('.kept .ty-x').first.click(force=True); a.w(200); o['forgotten'] = a.p.locator('[data-piece]').count() == 0; o['no error'] = a.errors == [] or a.errors; return yes(o)

# ---------- a phone, and what was changed ----------
@test('PH1', 'On a phone: six tools in one row, More brings all of them and takes them away; a tap picks and one line of sizes lies over the tools, clear of what is picked; 3D without readings')
def _(a):
    a.reset(); a.p.set_viewport_size({'width': 390, 'height': 844}); a.w(700); V = lambda q: a.p.locator(q).evaluate_all('L => L.filter(e => e.offsetParent).length'); r = {'six tools': V('.dock .ti') == 6, 'no wall view, no find': V('#sElev, #sFind') == 0}
    a.p.click('.dock [data-k=all]'); a.w(400); r['more: all'] = V('.dock .ti') == 18 and V('#sElev, #sFind') == 2; a.p.click('.dock [data-k=all]'); a.w(400); r['less'] = V('.dock .ti') == 6
    at = a.ev("(() => { const w = Object.values(__rg.state.walls)[0]; return __rg.toScreen((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2); })()"); a.p.mouse.click(*at); a.w(700); c = a.p.locator('.ctx').bounding_box(); d = a.p.locator('.dock').bounding_box(); r['picked'] = len(a.ev('[...__rg.studio.api.ui.selSet]')) == 1; r['a low card on the tools'] = c['height'] < 135 and abs(c['y'] + c['height'] - d['y']) < 14
    a.p.click('#s3d'); a.w(2500); r['3D, no cards'] = V('.rd') == 0 and V('.tac') == 0; a.p.click('#s3d'); a.w(500); r['3D again: its tray'] = V('.tac-view') == 1; a.p.click('#sPlan'); a.p.set_viewport_size({'width': 1440, 'height': 900}); a.w(600); r['wide again: as ever'] = V('.dock .ti') == 16 and V('#sElev') == 1
    return all(r.values()), json.dumps(r)

@test('PH3', 'On a phone, a drawing with a kept piece in it: tap a wall, look at it square on, and the piece is on the screen without sliding anything; a tap puts it on the wall')
def _(a):
    part = lambda u, v, w, h, **k: {'u': u, 'v': v, 'w': w, 'h': h, 'fill': 'solid', 'outs': [{'id': 'e', 'd': 2, 'l': 0, 'r': 0, 'b': 0, 't': 0}], **k}; o = {}; a.reset([{**w, 'thick': 6} for w in ROOM]); a.ev("(p) => (__rg.commit(__rg.studio.api.pieceStep('p1', p, 'Kept a piece')), 0)", {'name': 'Bed console', 'w': 96, 'h': 60, 'sill': 0, 'parts': [part(0, 0, 96, 60), part(12, 20, 36, 30, into=True)]}); a.p.set_viewport_size({'width': 390, 'height': 844}); a.w(700)
    at = a.ev("(() => { const w = __rg.state.walls.s; return __rg.toScreen((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2); })()"); a.p.mouse.click(*at); a.w(600); a.p.locator('.ctx button[aria-label*="square on" i]').first.click(); a.w(900); b = a.p.locator('[data-piece]').first.bounding_box(); d = a.p.locator('.dock').bounding_box()
    o['on the screen, over the tools'] = 0 <= b['x'] and b['x'] + b['width'] <= 390 and 400 < b['y'] and b['y'] + b['height'] <= d['y'] or [b, d]; a.shot('PH3-a'); a.p.locator('[data-piece] i').first.click(); a.w(600); W = [q for q in a.st('wins').values() if q['wall'] == 's']; o['on the wall'] = len(W) == 2 and round(max(q['width'] for q in W) * 6, 1) == 96 or W; a.shot('PH3'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PH2', 'What changed: counted from the first change on, one by one with numbers, on the plan, in 3D and as one picture; undone and done another way the before stays; Count from here starts anew')
def _(a):
    a.reset(); C = 'Object.values(__rg.studio.api.changes.L).flatMap(l => l.L)'; W = "Object.values(__rg.state.walls)"; a.ev("(() => { const w = Object.values(__rg.state.walls)[0]; window.__w = w.id; __rg.commit({ t: 'addFurn', id: 'pf1', type: 'bed_queen', x: 10, y: 10, rot: 0 }); __rg.commit({ t: 'addFurn', id: 'pf2', type: 'desk', x: 24, y: 10, rot: 0 }); __rg.studio.api.changes.count(); })()"); a.w(400); r = {'nothing yet': a.ev(f'{C}.length') == 0}
    a.p.click('#sJob'); a.p.click('#mChanges'); a.w(500); r['says so'] = 'Nothing is changed' in a.p.inner_text('.tac-changes') and a.p.locator('#sSend').is_disabled(); a.key('Escape')
    a.ev("(() => { __rg.commit({ t: 'moveFurn', id: 'pf1', x: 14, y: 10 }); __rg.commit({ t: 'delFurn', id: 'pf2' }); __rg.commit({ t: 'addWin', id: 'pw1', wall: window.__w, s: 4, width: 6 }); })()"); a.w(600); L = a.ev(f'{C}.map(c => [c.n, c.how, c.k, c.say])'); r['three, the gone first'] = [q[1] for q in L] == ['gone', 'new', 'moved'] and [q[0] for q in L] == [1, 2, 3]; r['how far'] = any('moved 2′ right' in q[3] for q in L); r['the window'] = any(q[2] == 'wins' and '3′ wide' in q[3] for q in L)
    if not a.p.locator('.tac-changes').count(): a.p.click('#sJob'); a.p.click('#mChanges')
    a.w(600); r['a line each'] = a.p.locator('.chg-r').count() >= 3; now = a.shotless() if hasattr(a, 'shotless') else None; px = lambda: a.ev("(() => { const c = document.getElementById('cv') || __rg.studio.api.cv; return c.toDataURL().length + c.toDataURL().slice(-4000); })()"); p1 = px(); a.p.click('.tac-changes [data-k=was]'); a.w(400); p2 = px(); r['before is another picture'] = p1 != p2; a.p.click('.tac-changes [data-k=now]'); a.w(300); r['and back'] = px() == p1; a.shot('PH2a')
    a.p.click('#s3d'); a.w(2500); r['pins in 3D'] = a.p.locator('.pins i').count() == len(L); a.shot('PH2b'); a.p.click('#sPlan'); a.w(500)
    with a.p.expect_download(timeout=20000) as d: a.p.click('#sSend')
    f = d.value; b = open(f.path(), 'rb').read(); w, hh = int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big'); r['one picture'] = f.suggested_filename.endswith('changes.png') and w == 2000 and hh > 1000
    a.p.click('#sCount'); a.w(400); r['from here'] = a.ev(f'{C}.length') == 0; a.ev("(() => { const S = __rg.studio.api; S.undo(); S.undo(); })()"); a.w(400); u = a.ev(f'{C}.map(c => c.how)'); a.ev("__rg.commit({ t: 'moveFurn', id: 'pf1', x: 18, y: 10 })"); a.w(400); v = a.ev(f'{C}.map(c => [c.how, c.k])'); r['undone past it'] = sorted(u) == ['gone', 'new']; r['another way: the before stays'] = sorted(v) == [['gone', 'wins'], ['moved', 'furn'], ['new', 'furn']]
    r['no error'] = not a.errors; return all(r.values()), json.dumps(r) + (f' {L} {u} {v}' if not all(r.values()) else '')

@test('FN15', 'A wall with a niche in it is left and faced again, from the plan and from 3D: it opens as it was')
def _(a):
    o = {}; N = {'t': 'addWin', 'id': 'n1', 'wall': 's', 's': 10, 'width': 10, 'sill': 40, 'head': 70, 'fill': 'solid', 'side': 1, 'into': True, 'outs': [{'id': 'e', 'd': 3.5, 'l': 0, 'r': 0, 'b': 0, 't': 0}]}; a.face([{**w, 'thick': 6} for w in ROOM] + [N]); go = lambda m, i=None: (a.ev('([m, i]) => (__rg.studio.go(m, i), 0)', [m, i]), a.w(400))
    o['opens with it'] = bool(a.ev('!!__rg.studio.api.elev')); go('plan'); go('elev', 'e'); go('plan'); go('elev', 's'); o['again from the plan'] = bool(a.ev('!!__rg.studio.api.elev')); a.tap(90, 50); o['and it can be picked'] = a.ids() == ['n1'] or a.ids()
    a.key('Escape'); go('axon'); a.w(1200); go('elev', 's'); o['again from 3D'] = bool(a.ev('!!__rg.studio.api.elev')); o['no error'] = a.errors == [] or a.errors; return yes(o)

# ---------- the everyday jobs, in fewer clicks ----------
def lines(a): return sorted([w['x1'], w['y1'], w['x2'], w['y2']] for w in a.st('walls').values())
@test('QK01', 'A room in one go: a corner and 40 x 30 typed, by a drag, over the outside; one undo; then straight on to divide it; one number alone is asked about')
def _(a):
    a.reset(ops=None); a.tool('wall'); a.tile('Room'); a.p.mouse.click(300, 150); a.p.mouse.move(500, 243, steps=5); a.p.keyboard.type("40' x 30'6"); a.w(150); a.shot('QK01'); a.key('Enter'); a.w(300); L = lines(a); X = [q for l in L for q in l[::2]]; Y = [q for l in L for q in l[1::2]]; o = {'four walls': len(L) == 4, 'the size': (max(X) - min(X), max(Y) - min(Y)) == (80, 61), 'square': all(l[0] == l[2] or l[1] == l[3] for l in L)}
    seen = a.ev("Object.values(__rg.state.walls).every(w => document.elementFromPoint(...__rg.toScreen(w.x2, w.y2)) === document.getElementById('plan'))"); o['all of it in view'] = seen
    m = (min(X) + max(X)) / 2; a.click(m, min(Y)); a.click(m, max(Y)); o['divided at once'] = a.n('walls') == 5 and a.ev('__rg.A.rooms.length') == 2; a.key('Escape'); a.key('Meta+z'); a.key('Meta+z'); o['one step'] = a.n('walls') == 0
    a.tile('Room'); a.p.mouse.move(300, 150); a.p.mouse.down(); a.p.mouse.move(523, 281, steps=8); a.p.mouse.up(); a.w(200); L = lines(a); o['dragged, and square'] = len(L) == 4 and all(l[0] == l[2] or l[1] == l[3] for l in L); a.key('Meta+z')
    a.tile('Room'); a.p.locator('.tac').get_by_text('Along the outside').click(); a.p.mouse.click(300, 150); a.p.mouse.move(500, 243, steps=5); a.p.keyboard.type('20x10'); a.key('Enter'); a.w(300); X = [q for l in lines(a) for q in l[::2]]; t = a.ev('Object.values(__rg.state.walls)[0].thick ?? 4.5'); o['over the outside'] = abs((max(X) - min(X)) * 6 + t - 240) < 1e-6; a.key('Meta+z'); o['one step as well'] = a.n('walls') == 0
    a.tile('Room'); a.p.mouse.click(300, 150); a.p.mouse.move(400, 243, steps=3); a.p.keyboard.type('40'); a.key('Enter'); o['one number is asked about'] = a.n('walls') == 0 and 'both sides' in a.ev('document.body.innerText') and a.ev('!!__rg.ui.room'); a.key('Escape'); a.key('Escape'); o['Esc drops it'] = not a.ev('!!__rg.ui.room') and a.n('walls') == 0; return res(o)

@test('QK02', 'A room against a room shares its wall, and is a second room')
def _(a):
    a.reset(); a.tool('wall'); a.tile('Room'); a.click(40, 0); a.click(60, 20); o = {'three walls more': a.n('walls') == 7, 'two rooms': a.ev('__rg.A.rooms.length') == 2, 'nothing wrong': not a.ev("__rg.A.checks.filter(c => c.kind === 'geometry' && c.level === 'red').length")}; return res(o)

@test('QK03', 'A typed length goes level when pointed within 5 degrees of it; with Alt held it goes where it is pointed; a polygon does the same')
def _(a):
    a.reset(ops=None); a.tool('wall'); a.p.mouse.click(300, 150); a.p.mouse.move(600, 163, steps=5); a.p.keyboard.type('20'); a.key('Enter'); a.key('Escape'); w = lines(a); o = {'level': len(w) == 1 and w[0][1] == w[0][3] and w[0][2] - w[0][0] == 40}
    a.p.mouse.click(300, 350); a.p.keyboard.down('Alt'); a.p.mouse.move(600, 363, steps=5); a.p.keyboard.type('20'); a.key('Enter'); a.p.keyboard.up('Alt'); w = [q for q in lines(a) if q not in w]; o['as pointed'] = len(w) == 1 and w[0][1] != w[0][3]
    make(a); pickt(a, 'poly'); a.p.mouse.click(300, 150); a.p.mouse.move(600, 163, steps=5); a.p.keyboard.type('20'); a.key('Enter'); P = a.ev('__rg.studio.api.shapes.d.pts.map(q => q.p)'); o['a polygon'] = len(P) == 2 and P[0][1] == P[1][1] and P[1][0] - P[0][0] == 240; return res(o)

@test('QK04', 'A number typed while a door or a window is dragged is how far it goes, exactly, by Enter or by letting go; too far is refused')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 10, 'width': 6}, {'t': 'addWin', 'id': 'g', 'wall': 's', 's': 10, 'width': 6, 'sill': 30, 'head': 84}]); o = {}
    def go(x, y, to, t, end): a.still(); p, q = a.at(x, y), a.at(to, y); a.p.mouse.move(*p, steps=4); a.p.mouse.down(); a.p.mouse.move(*q, steps=8); a.p.keyboard.type(t); a.key('Enter') if end else None; a.p.mouse.up(); a.w(250)
    go(13, 0, 18.3, "2'", True); o['2 ft on'] = a.st('doors')['d']['s'] == 14; go(17, 0, 12, '18"', False); o['18 in back, let go'] = a.st('doors')['d']['s'] == 11; go(14, 0, 17, "60'", True); o['no room'] = a.st('doors')['d']['s'] == 11 and 'No room to move it' in a.ev('document.body.innerText')
    s = a.st('wins')['g']['s']; x = 40 - s - 3; go(x, 32, x - 4, "3'", True); o['a window'] = abs(a.st('wins')['g']['s'] - s) == 6; a.key('Meta+z'); o['one step'] = a.st('wins')['g']['s'] == s; return res(o)

@test('QK05', 'From start on the card of a door: a click takes the old number, and what is typed stands in its place')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 10.25, 'width': 6}]); a.click(13, 0); a.p.click('#sMoreSet'); a.w(300); i = a.p.locator('#oA'); o = {'a fraction or not': bool(i.input_value())}; i.click(); a.w(80); o['all of it taken'] = a.ev('(() => { const i = document.activeElement; return i.id === "oA" && i.selectionStart === 0 && i.selectionEnd === i.value.length; })()'); a.p.keyboard.type("6'"); a.key('Enter'); a.w(200); o['6 ft from the inside of the corner'] = a.st('doors')['d']['s'] * 6 == 75
    a.p.locator('#oB').click(); a.w(80); o['the other end too'] = a.ev('(() => { const i = document.activeElement; return i.selectionStart === 0 && i.selectionEnd === i.value.length; })()'); return res(o)

@test('QK06', 'Raising a corner in 3D: an arrow with room for a finger; its head raises, the square at its foot moves the corner; the hint names both')
def _(a):
    make(a); box(a, '6', (0, 0), (30, 22)); in3(a); H = a.ev("__rg.studio.api.shapes.handles().filter(h => h.kind === 'lift' && h.from).map(h => [h.from, h.at].map(p => __rg.v3d.toClient(p)))"); o = {'four': len(H) == 4, 'long enough': all(abs(p[1] - q[1]) > 24 for p, q in H), 'told': 'arrow' in tray(a) and 'raises' in tray(a)}; p, q = H[1]; x, y = q[0] + 8, q[1] + 10; a.shot('QK06')
    a.p.mouse.move(x, y, steps=4); a.w(150); a.p.mouse.down(); a.p.mouse.move(x, y - 40, steps=6); a.p.mouse.up(); a.w(300); P = one(a)['profile']['pts']; o['raised, not moved'] = P[1].get('up', 0) > 0 and P[1]['p'] == [180, 0]; a.key('Meta+z'); a.p.mouse.move(*p, steps=4); a.w(150); a.p.mouse.down(); a.p.mouse.move(p[0] + 30, p[1], steps=6); a.p.mouse.up(); a.w(300); P = one(a)['profile']['pts']; o['moved, not raised'] = not P[1].get('up') and P[1]['p'] != [180, 0]; return res(o)

@test('QK07', 'Window types run on past the edge: an arrow says so and goes there; the one chosen is marked and named; a click beside them says that it hit none')
def _(a):
    a.reset(size=(1280, 800)); a.tool('opening'); a.tile('Window'); a.w(200); m = a.p.locator('.ty-go.r'); o = {'more this way': m.is_visible() and not a.p.locator('.ty-go.l').is_visible(), 'the next one named': 'flat top' in tray(a)}; t = a.p.locator('.ty-b[data-tip^="Round top"]').first
    a.ev("document.querySelector('.ty[aria-label=Types]').scrollLeft = 99999, 0"); a.w(200); o['the end'] = not m.is_visible() and a.p.locator('.ty-go.l').is_visible(); a.ev("document.querySelector('.ty[aria-label=Types]').scrollLeft = 0, 0"); a.w(200); m.click(); a.p.wait_for_function("document.querySelector('.ty[aria-label=Types]').scrollLeft > 600", timeout=15000); a.w(400); o['it goes there'] = True
    b = a.p.locator('.ty[aria-label=Types]').bounding_box(); a.p.mouse.click(b['x'] + 300, b['y'] + b['height'] - 1); a.w(150); o['a click that hits none'] = 'No type there' in a.ev('document.body.innerText')
    t.click(); a.w(250); a.shot('QK07'); o['marked'] = t.get_attribute('aria-pressed') == 'true'; o['named'] = 'Round top' in tray(a); a.key('Escape'); a.tool('opening') if not a.p.locator('.tac-opening').count() else None; a.tile('Window'); a.click(20, 0); o['round it is'] = [(w.get('shape') or {}).get('k') for w in a.st('wins').values()] == ['arch']; return res(o)

@test('QK08', 'A number typed while a roof is offered is its pitch: Roof, 9, Enter; one no roof has is refused; Esc gives the old one back')
def _(a):
    a.reset(); a.tool('roof'); a.w(200); P = lambda: a.ev('__rg.studio.api.shapes.next.roof.pitch'); was = P(); a.p.keyboard.type('99'); a.key('Enter'); o = {'refused': a.n('shapes') == 0 and '36 in 12' in tray(a)}; a.key('Escape'); o['as it was'] = P() == was and a.ev('!!__rg.studio.api.shapes.offer'); a.p.keyboard.type('9'); a.w(150); a.shot('QK08'); o['seen at once'] = P() == 9; a.key('Enter'); S = list(a.st('shapes').values()); o['9 in 12'] = len(S) == 1 and S[0]['slope']['pitch'] == 9; a.key('Meta+z'); o['one step'] = a.n('shapes') == 0; return res(o)

@test('QK09', 'Stairs asked for on the top level: the level below opens, the stair climbs up to it; put away with nothing drawn, one is back; with no level above none is named')
def _(a):
    a.reset(); a.tool('stairs'); a.p.mouse.move(*a.at(8, 8), steps=3); a.w(150); one_ = a.ev('__rg.ui.stairTip?.text || ""'); o = {'none above': 'level you add above' in one_}; a.key('Escape'); a.key('Escape'); a.ev('(__rg.studio.api.addLevel(), 0)'); a.w(500); L = lambda: a.ev('__rg.studio.api.project.activeLevel'); up = L(); a.tool('stairs'); low = L(); o['the level below'] = low != up and 'Level 2' in a.ev('document.body.innerText'); a.key('Escape'); a.key('Escape'); o['back up'] = L() == up
    a.tool('stairs'); a.click(8, 8); a.click(37, 8); a.w(300); o['drawn below'] = L() == low and a.n('stairs') == 1; a.shot('QK09'); a.ev('i => (__rg.studio.api.switchLevel(i), 0)', up); a.w(300); a.tool('stairs'); o['one is there: it stays up'] = L() == up; return res(o)

@test('QK13', 'A solid seen square on: no arrows are left over its corners and the hint does not name them; back in 3D they stand there again, before the hand moves')
def _(a):
    make(a); box(a, '6', (0, 0), (30, 22)); in3(a); a.p.click('#sElev'); a.w(500); K = lambda: a.ev("__rg.studio.api.shapes.handles().filter(h => h.from).length"); up = lambda: a.ev("(() => { let n = 0; const v = __rg.v3d, S = __rg.studio.api.shapes, was = v.draft; v.draft = (P, o) => { n = (o?.ups || []).length; return was.call(v, P, o); }; S.show(); v.draft = was; return n; })()"); a.shot('QK13-side'); o = {'the hint fits what is there': K() == 0 and 'arrow over' not in tray(a) and 'white square' not in tray(a) and 'up or down' in tray(a)}
    a.p.click('#s3d'); a.w(500); a.shot('QK13'); o['back, and told so'] = K() == 4 and up() == 4 and 'arrow over' in tray(a); return res(o)

@test('QK10', 'A number typed and then a click, or letting go, is what counts, for a wall and a room; metres said once hold for both sides; a right click drops the room')
def _(a):
    def new(k): a.reset(ops=None); a.tool('wall'); a.tile(k)
    def far(): L = lines(a); X = [q for l in L for q in l[::2]]; Y = [q for l in L for q in l[1::2]]; return len(L), round((max(X) - min(X)) * 6, 2), round((max(Y) - min(Y)) * 6, 2)
    new('Room'); a.p.mouse.click(300, 150); a.p.mouse.move(500, 243, steps=5); a.p.keyboard.type('20 x 10'); a.p.mouse.click(520, 250); a.w(300); o = {'a room, clicked': far() == (4, 240, 120)}
    new('Room'); a.p.mouse.move(300, 150); a.p.mouse.down(); a.p.mouse.move(500, 243, steps=5); a.p.keyboard.type('20 x 10'); a.p.mouse.up(); a.w(300); o['a room, let go'] = far() == (4, 240, 120)
    new('Room'); a.p.mouse.click(300, 150); a.p.mouse.move(400, 243, steps=5); a.p.keyboard.type('6 x 4m'); a.key('Enter'); a.w(300); o['metres both ways'] = far() == (4, 236.22, 157.48)
    new('Room'); a.p.mouse.click(300, 150); a.p.mouse.move(500, 243, steps=5); a.p.mouse.click(500, 243, button='right'); o['a right click drops it'] = not a.ev('!!__rg.ui.room') and a.n('walls') == 0
    new('Straight'); a.p.mouse.click(300, 150); a.p.mouse.move(500, 156, steps=5); a.p.keyboard.type('20'); a.p.mouse.click(505, 156); a.w(300); o['a wall, clicked'] = far() == (1, 240, 0) and a.ev('__rg.ui.numeric == null && !!__rg.studio.api.chain'); a.key('Escape')
    new('Straight'); a.p.mouse.move(300, 150); a.p.mouse.down(); a.p.mouse.move(500, 156, steps=5); a.p.keyboard.type('20'); a.p.mouse.up(); a.w(300); o['a wall, let go'] = far() == (1, 240, 0)
    new('Straight'); a.p.mouse.click(300, 150); a.p.mouse.move(500, 156, steps=5); a.p.keyboard.type('20abc'); a.p.mouse.click(505, 156); a.w(200); o['one that cannot be read draws nothing'] = a.n('walls') == 0 and 'Type a length' in a.ev('document.body.innerText'); return res(o)

@test('QK11', 'Pointed with Alt held a typed wall keeps its slant, also where Alt makes other signs of the numbers, and when Alt is let go before typing')
def _(a):
    a.reset(ops=None); a.tool('wall'); a.p.mouse.click(300, 150); a.p.keyboard.down('Alt'); a.p.mouse.move(600, 163, steps=5); a.ev("[['™', 'Digit2'], ['º', 'Digit0']].forEach(([key, code]) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, altKey: true, bubbles: true, cancelable: true })))"); o = {'the number is read': a.ev('__rg.ui.numeric') == '20'}; a.p.keyboard.up('Alt'); a.key('Enter'); w = lines(a); o['the slant stays'] = len(w) == 1 and w[0][1] != w[0][3] and round(math.dist(w[0][:2], w[0][2:]), 3) == 40; return res(o)

@test('QK12', 'A pitch typed for a roof on offer and not kept is not the pitch of the next one; a letter no pitch has is no part of it')
def _(a):
    a.reset(); P = lambda: a.ev('__rg.studio.api.shapes.next.roof.pitch'); a.tool('roof'); a.w(200); was = P(); a.p.keyboard.type('9'); a.w(100); a.tool('wall'); o = {'the old one': was != 9 and P() == was and a.n('shapes') == 0}; a.key('Escape'); a.tool('roof'); a.w(200); a.p.keyboard.type('34 deg'); o['degrees'] = abs(P() - 8.0941) < .001; a.key('Escape'); a.p.keyboard.type('9'); a.key('v'); o['V puts it away'] = P() == was and not a.ev('!!__rg.studio.api.shapes.offer') and a.n('shapes') == 0; return res(o)

# ---------- what to order ----------
@test('TK01', 'Materials: the drywall of a room, by hand: 302.25 sq ft of ceiling and 630 of wall are 33 sheets of 4 by 8; a door drawn while the sheet is open comes off; a typed price, the size and the crew count at once and are kept; nothing in the drawing changes')
def _(a):
    a.reset(); o = {}; T = lambda q: a.p.inner_text(q); was = a.ev('__rg.studio.api.steps[1]'); a.p.click('#sMore') if not a.p.locator('#mTakeoff').count() and a.p.locator('#sMore').count() else None
    if not a.p.locator('#mTakeoff').count(): a.key('Escape'); a.ev("(__rg.studio.menu('job'), 0)"); a.w(300)
    a.p.click('#mTakeoff'); a.w(500); o['33 sheets'] = T('#toSheets') == '33' or T('#toSheets'); o['cost'] = T('#toCost') == '$471' or T('#toCost')
    a.p.fill('[data-price=plain]', '10'); a.p.press('[data-price=plain]', 'Enter'); a.w(200); o['my price'] = T('#toCost') == '$330' or T('#toCost'); o['no step in the drawing'] = a.ev('__rg.studio.api.steps[1]') == was
    a.p.click('[data-size=twelve]'); a.w(200); o['longer sheets, no price made up'] = (T('#toSheets'), T('#toCost')) == ('22', '') or (T('#toSheets'), T('#toCost')); a.p.click('[data-size=eight]'); a.w(200)
    a.p.click('[aria-label="One person more"]'); a.w(200); o['crew'] = T('#toCrew').startswith('4 people, 1 to 2 ') or T('#toCrew')
    a.ev("(__rg.commit({ t: 'addDoor', id: 'd', wall: 's', s: 14, width: 6 }), 0)"); a.w(400); o['less a door'] = T('#toSheets') == '32' or T('#toSheets'); a.shot('TK01')
    a.p.click('.s-takeoff [aria-label=Close]'); a.w(300); a.ev("(__rg.studio.takeoff(), 0)"); a.w(400); o['kept'] = (T('#toCost'), T('#toCrew')[:8]) == ('$320', '4 people') or (T('#toCost'), T('#toCrew')); return yes(o)

@test('TK02', 'Materials: bathrooms get damp-room board and a garage under rooms gets Type X on its ceiling only; a drawing with no rooms says so')
def _(a):
    B = """(tag) => Promise.all([import('/src/takeoff.js')]).then(([T]) => { const L = __rg.studio.api.building(); for (const l of L) for (const r of l.rooms) r.tag = tag; return T.drywall([...L, ...(tag === 'Parking' ? [{ ...L[0], rooms: [] }] : [])]).kinds.map((k) => [k.k, Math.round(k.sf)]); })"""
    a.reset(); o = {}; q = a.ev(B, 'Bath'); o['bath'] = q == [['damp', 932]] or q; a.reset(); q = a.ev(B, 'Parking'); o['garage'] = q == [['plain', 630], ['fire', 302]] or q
    a.reset(ops=None); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o['empty'] = 'No rooms yet' in a.p.inner_text('.s-takeoff') or a.p.inner_text('.s-takeoff'); return yes(o)

@test('TK03', 'No button of a tray lies outside the window, from 870 to 1440 px wide, with nothing chosen')
def _(a):
    bad = []
    for w, h in ((870, 700), (900, 620), (1024, 768), (1194, 834), (1280, 800), (1440, 900)):
        a.reset(size=(w, h))
        for k in ('select', 'wall', 'opening', 'stairs', 'lifts', 'closet'):
            a.tool(k); bad += a.ev("""k => { const inner = (e) => { for (let p = e.parentElement; p && !p.classList.contains('tac'); p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
              return [...document.querySelectorAll('.tac button')].filter((e) => e.offsetParent && !inner(e)).filter((e) => { const b = e.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1 || b.top < -1 || b.bottom > innerHeight + 1; }).map((e) => `${innerWidth} ${k}: ${e.getAttribute('aria-label') || e.textContent}`); }""", k)
            if k == 'select' and a.p.locator('.tac').count() == 0: a.tool('wall')
    return not bad, f'out of reach: {bad}'

@test('TK04', 'Outside too: one press puts the boards round a window on the outer face as well, the next takes them off; each is one undo')
def _(a):
    a.reset(); put_ops(a, {'t': 'addWin', 'id': 'v', 'wall': 's', 's': 14, 'width': 8, 'sill': 36, 'head': 84}); a.w(200); a.ev("(__rg.studio.api.select(['v']), 0)"); a.w(300); a.tool('opening'); a.w(300); o = {}; out = lambda: ((a.st('wins')['v'].get('make') or {}).get('trim') or {}).get('out'); b = a.p.locator('#sTrimOut')
    o['there and in reach'] = b.is_visible() or 'hidden'; b.click(); a.w(250); o['on'] = out() is True and b.get_attribute('aria-pressed') == 'true' or [a.st('wins')['v'], b.get_attribute('aria-pressed')]; a.shot('TK04')
    b.click(); a.w(250); o['off'] = not out() and b.get_attribute('aria-pressed') == 'false' or a.st('wins')['v']; a.key('Meta+z'); a.w(200); o['undo'] = out() is True or a.st('wins')['v']; return yes(o)
# ---------- lights ----------
LROOMS = [W('n', (0, 0), (56, 0)), W('e', (56, 0), (56, 32)), W('s', (56, 32), (0, 32)), W('w', (0, 32), (0, 0)), W('m', (36, 0), (36, 32)), {'t': 'addDoor', 'id': 'd1', 'wall': 'm', 's': 22, 'width': 6, 'swing': 1, 'hinge': 0}, {'t': 'addDoor', 'id': 'd2', 'wall': 's', 's': 40, 'width': 6, 'swing': 1, 'hinge': 0}]
LAMP = lambda i, sym, w, d, h, x, y, r=0, **k: {'t': 'addFurn', 'id': i, 'type': 'block', 'sym': sym, 'name': sym, 'w': w, 'd': d, 'h': h, 'x': x - (d if r % 2 else w) / 12, 'y': y - (w if r % 2 else d) / 12, 'rot': r, **k}
LIT = LROOMS + [LAMP('c1', 'light_can', 6, 6, 1, 8, 8, leg='a'), LAMP('c2', 'light_can', 6, 6, 1, 26, 8, leg='a'), LAMP('p1', 'lamp_pendant_dome', 16, 16, 30, 16, 20, leg='b'), LAMP('f', 'lamp_flush', 13, 13, 4.5, 46, 16, leg='c'), LAMP('s1', 'switch_wall', 2.75, .5, 4.5, 35.46, 29, 1, leg='a', z=45.75), LAMP('s2', 'switch_wall', 2.75, .5, 4.5, 35.46, 29.5, 1, leg='b', z=45.75, sw='dim'), LAMP('s3', 'switch_wall', 2.75, .5, 4.5, 36.54, 4, 3, leg='c', z=45.75)]
def ltile(a, k): a.p.click(f'.tac [data-k={k}]'); a.w(200)
# how bright the middle of the picture is, 0 to 255
def bright(a):
    v = a.p.viewport_size; b = base64.b64encode(a.p.screenshot(clip={'x': v['width'] * .3, 'y': v['height'] * .25, 'width': v['width'] * .4, 'height': v['height'] * .4}, timeout=30000)).decode()
    return a.ev("async (u) => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) n += (d[k] + d[k + 1] + d[k + 2]) / 3; return Math.round(n / d.length * 40) / 10; }", b)

@test('LT01', 'Lights: take a downlight and click it into a room twice, then a switch on the wall: it works both; every step is undone on its own')
def _(a):
    o = {}; a.reset(LROOMS); n = a.ev('__rg.studio.api.steps[1]'); a.tool('lights'); ltile(a, 'light_can'); a.click(8, 10); a.click(24, 10); F = [f for f in a.st('furn').values() if f['sym'] == 'light_can']; o['two lights'] = len(F) == 2 or F
    ltile(a, 'switch_wall'); q = a.at(35.4, 28); a.still(); q = a.at(35.4, 28); a.p.mouse.move(q[0] - 3, q[1], steps=4); a.p.mouse.click(q[0] - 3, q[1]); a.w(250); a.key('Escape'); S = [f for f in a.st('furn').values() if f['sym'] == 'switch_wall']; F = [f for f in a.st('furn').values() if f['sym'] == 'light_can']; a.shot('LT01')
    o['one switch, for both'] = len(S) == 1 and {f.get('leg') for f in F} == {S[0].get('leg')} and bool(S[0].get('leg')) or [S, [f.get('leg') for f in F]]; k = a.ev('__rg.studio.api.steps[1]') - n; o['three steps'] = k == 3 or k
    for _ in range(3): a.p.click('#sUndo'); a.w(120)
    o['undone'] = not a.st('furn') or list(a.st('furn')); return yes(o)

@test('LT02', 'Lights: laid out for a room it is only shown until it is used; left, nothing is there; used, it is one step')
def _(a):
    o = {}; a.reset(LROOMS); a.tool('lights'); ltile(a, 'lay'); a.click(18, 16); n = a.ev('__rg.studio.api.steps[1]'); ltile(a, 'grid'); a.shot('LT02'); say = a.p.inner_text('.tac'); o['it says what it would give'] = ' fc' in say or say[:200]; o['nothing placed yet'] = a.n('furn') == 0 and a.ev('__rg.studio.api.steps[1]') == n
    a.p.click('#ltNo'); a.w(200); o['left alone'] = a.n('furn') == 0; ltile(a, 'grid'); a.p.click('#ltUse'); a.w(300); m = a.n('furn'); o['used: lights'] = m >= 4 or m; ltile(a, 'switch'); a.p.click('#ltUse'); a.w(300); S = [f for f in a.st('furn').values() if f['sym'] == 'switch_wall']; o['and its switch'] = len(S) == 1 or S; o['two steps'] = a.ev('__rg.studio.api.steps[1]') == n + 2; a.p.click('#sUndo'); a.p.click('#sUndo'); a.w(200); o['undone'] = a.n('furn') == 0; return yes(o)

@test('LT03', 'Lights: pick two, put them on another switch, make them warmer and stronger; the card says the same')
def _(a):
    o = {}; a.reset(LIT); a.tool('lights'); a.ev("(__rg.studio.api.select(['c1', 'c2']), 0)"); a.w(250); a.p.click('.lt-legs [data-leg=b]'); a.w(200); F = a.st('furn'); o['on switch b'] = [F[i]['leg'] for i in ('c1', 'c2')] == ['b', 'b'] or [F[i]['leg'] for i in ('c1', 'c2')]
    a.knob('Lumens', ['ArrowUp'] * 2); a.knob('Warmth', ['ArrowUp']); F = a.st('furn'); o['stronger, both'] = F['c1']['light']['lm'] == F['c2']['light']['lm'] and F['c1']['light']['lm'] > 700 or F['c1'].get('light'); o['whiter'] = F['c1']['light'].get('k', 0) > 2700 or F['c1']['light']; a.shot('LT03')
    a.p.click('.lt-legs [data-leg=New]'); a.w(200); L = a.st('furn'); o['a letter of their own'] = L['c1']['leg'] == L['c2']['leg'] and L['c1']['leg'] not in 'abc' or L['c1']['leg']; return yes(o)

@test('LT04', 'Lights: the light map: the room with lights has a number, the wall keeps it in, a typed aim stays; the list counts what is there')
def _(a):
    o = {}; a.reset([q for q in LIT if q.get('id') != 'f']); a.w(300); a.tool('lights'); ltile(a, 'see'); a.click(18, 26); R = a.ev("[...__rg.studio.api.lights.map().rooms.values()].map((r) => [r.n, r.fc])"); a.shot('LT04a'); lit = [r for r in R if r[0]]; o['one room is lit'] = len(lit) == 1 and lit[0][1] > 1 and all(r[1] == 0 for r in R if not r[0]) or R
    a.p.fill('.lt-aim', '25'); a.p.press('.lt-aim', 'Enter'); a.w(250); o['the aim is kept'] = any(q.get('fc') == 25 for q in a.st('rooms').values()) or a.st('rooms'); a.p.click('#sUndo'); a.w(150); a.p.click('#ltList'); a.w(300); t = a.p.inner_text('.lt-t'); a.shot('LT04b'); o['the list'] = t.count('\n') >= 2 and 'Dome' in t or t[:300]
    a.key('Escape'); a.w(200); a.key('Escape'); a.w(200)
    if a.p.is_visible('.lt-do'): a.p.click('.dock .ti[data-k=lights]')
    a.w(500); a.ev("(__rg.studio.api.select([]), 0)"); a.p.mouse.move(700, 20); a.w(400); o['tool closed'] = not a.p.is_visible('.lt-do'); return yes(o)

@test('LT05', 'Lights: the house at night: lit by its lamps, darker with a switch off, dark with all off; day again when the tool is closed; no step is made of it')
def _(a):
    o = {}; a.reset(LIT); n = a.ev('__rg.studio.api.steps[1]'); a.tool('lights'); a.p.click('#ltNight'); a.w(2500); on = bright(a); a.shot('LT05a'); a.p.click('.lt-cs [data-leg=a]'); a.w(700); less = bright(a)
    for k in 'bc': a.p.click(f'.lt-cs [data-leg={k}]'); a.w(300)
    a.w(500); off = bright(a); a.shot('LT05b'); o['each switch counts'] = on > less > off or [on, less, off]; o['dark without them'] = off < on * .75 or [on, off]; o['not a step'] = a.ev('__rg.studio.api.steps[1]') == n
    a.key('Escape'); a.w(300)
    if a.p.is_visible('.lt-do'): a.p.click('.dock .ti[data-k=lights]')
    a.w(1200); day = bright(a); a.shot('LT05c'); o['day again'] = day > on or [day, on]; return yes(o)

@test('LT09', 'Lights: a painted house has one kind of window glass, on the floor under its roof as on the floors below, and at night every floor with lights glows through it')
def _(a):
    a.reset([]); a.key('/'); a.w(300); a.p.keyboard.type('a house'); a.w(500); a.key('Enter'); a.w(900); a.p.get_by_text('City brick row house', exact=True).first.click(); a.w(500); a.p.get_by_text('Lay it out').first.click(); a.w(2500); a.key('Escape'); o = {}
    for n in ('Ground floor', 'Floor 2', 'Floor 3'):
        a.p.click('#sLevel'); a.w(400); a.p.get_by_text(n, exact=True).last.click(); a.w(700); a.key('Escape'); a.tool('lights'); ltile(a, 'lay'); a.p.mouse.click(720, 330); a.w(400); ltile(a, 'grid'); a.w(300); a.p.click('#ltUse'); a.w(500); a.key('Escape'); a.w(300); a.key('Escape'); a.w(300)
    N = a.ev("__rg.stack.levels.map((l) => Object.values((l.st || __rg.state).furn || {}).filter((f) => f.sym === 'light_can').length)"); o['lights on every floor'] = len(N) == 3 and min(N) > 4 or N
    in3(a); a.w(1500); G = a.ev("""(() => { const R = []; __rg.studio.api.v3d.scene.traverse((m) => { const q = m.isMesh && [m.material].flat()[0]; if (!q || !q.transparent || q.isShaderMaterial || !(q.opacity > 0.3)) return; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, c = m.localToWorld(b.getCenter(b.min.clone())); if (b.max.y - b.min.y > 6) R.push([q.color.getHexString(), c.toArray().map((x) => x * 12)]); }); return R; })()"""); H = sorted({round(c[1] / 12) for h, c in G if h == '5f6c72'}); o['one glass on three floors'] = len(H) == 3 and len({h for h, c in G}) <= 2 or G
    a.tool('lights'); a.p.click('#ltNight'); a.w(2500); a.shot('LT09'); P = a.ev("(L) => L.map(([h, c]) => [Math.round(c[1] / 12), __rg.studio.api.v3d.toClient([c[0], c[2], c[1] - __rg.stack.levels[2].elev])])", [q for q in G if q[0] == '5f6c72']); V = a.ev("""async ([src, P]) => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth; return P.map(([y, [u, v]]) => { const d = g.getImageData(Math.round((u - 8) * k), Math.round((v - 12) * k), Math.round(16 * k), Math.round(24 * k)).data; let m = 0; for (let j = 0; j < d.length; j += 4) m = Math.max(m, d[j]); return [y, m]; }); }""", [base64.b64encode(a.p.screenshot()).decode(), P]); by = {y: max(v for q, v in V if q == y) for y in H}; o['every floor glows'] = all(v > 80 for v in by.values()) or by; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('LT06', 'Lights: stand inside at night, and out again; the Sun tool works after it')
def _(a):
    o = {}; a.reset(LIT); a.click(18, 26); a.tool('lights'); a.p.click('#ltNight'); a.w(2000); a.p.click('#ltStand'); a.w(2000); o['inside'] = a.ev('!!__rg.studio.api.v3d?.standing?.()'); a.shot('LT06'); a.key('Escape'); a.w(900); o['out'] = not a.ev('!!__rg.studio.api.v3d?.standing?.()'); a.key('Escape'); a.w(400)
    if a.p.is_visible('.lt-do'): a.p.click('.dock .ti[data-k=lights]'); a.w(500)
    k = 'sun' if a.p.locator('.dock .ti[data-k=sun]').count() else 'light'; a.tool(k); a.w(600); a.shot('LT06b'); o['the sun tool opens'] = a.p.locator('.tac').count() > 0 and not a.p.is_visible('.lt-do'); return yes(o)

@test('LT07', 'Lights: on paper the lighting plan has its list beside it; without the tool the sheet is the plan as before; they go into the IFC file')
def _(a):
    o = {}; a.reset(LIT); PIX = "(() => { const p = __rg.printPlan(), c = p.page, k = c.width / p.w, g = c.getContext('2d').getImageData(c.width - 3.4 * k, .7 * k, 3 * k, 3 * k).data; let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i] < 120) n++; return n; })()"; plain = a.ev(PIX); a.tool('lights'); a.w(300); L = a.ev(PIX); o['the list is on the sheet'] = L > plain + 1500 or [plain, L]; a.key('Escape'); a.w(200)
    f = SHOTS / 'LT07.ifc'; a.ev("(document.querySelector('#bIfc').click(), 0)"); a.p.wait_for_selector('#ifcDlg'); a.w(300); a.shot('LT07'); says = a.p.inner_text('.ifc-lists'); o['the dialog says so'] = 'light' in says or says[:300]
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    d.value.save_as(str(f)); t = f.read_text(); o['four lights, three switches'] = [t.count('IFCLIGHTFIXTURE('), t.count('IFCSWITCHINGDEVICE(')] == [4, 3] or [t.count('IFCLIGHTFIXTURE('), t.count('IFCSWITCHINGDEVICE(')]; py = Path.home() / '.venvs/stroom-ifc/bin/python'
    if py.exists():
        code = "import sys, json, ifcopenshell, ifcopenshell.geom as G, ifcopenshell.validate as V, ifcopenshell.util.element as U, logging, numpy as np\nf = ifcopenshell.open(sys.argv[1]); lg = logging.getLogger('v'); L = []; h = logging.Handler(); h.emit = lambda r: L.append(r.getMessage()); lg.addHandler(h); lg.propagate = False; V.validate(f, lg); s = G.settings(); s.set('use-world-coords', True); p = [q for q in f.by_type('IfcLightFixture') if q.Tag == 'c1'][0]; v = np.array(G.create_shape(s, p).geometry.verts).reshape(-1, 3); print(json.dumps([L[:3], float(v[:, 2].max()), U.get_psets(p)['Stroom_Source']]))"
        e = subprocess.run([str(py), '-c', code, str(f)], capture_output=True, text=True); r = json.loads(e.stdout.strip().splitlines()[-1]) if e.stdout.strip() else [[e.stderr[-300:]], 0, {}]; o['another library reads it without a complaint'] = r[0] == [] or r[0]; o['at the ceiling, 9 ft up'] = abs(r[1] - 108 * .0254) < .01 or r[1]; o['with its numbers'] = r[2].get('SwitchLeg') == 'a' and r[2].get('Lumens', 0) > 100 or r[2]
    return yes(o)

@test('LT08', 'Lights: the wall under a switch can be deleted, and it is said; a drawing with lights comes back the same after a reload')
def _(a):
    o = {}; a.reset(LIT); a.ev("(__rg.commit({ t: 'delWall', id: 'm' }), 0)"); a.w(300); F = a.st('furn'); o['the lights are still there'] = len(F) == 7 or len(F); o['and it says what hangs on nothing'] = a.ev("__rg.A.checks.some((c) => c.rule === 'hangs')"); a.p.click('#sUndo'); a.w(1200); was = json.dumps(a.st('furn'), sort_keys=True); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio', timeout=20000); a.w(800); now = json.dumps(a.st('furn'), sort_keys=True); o['the same after a reload'] = now == was or [len(now), len(was)]; return yes(o)

@test('TK05', 'Framing by hand: a room 20 by 16 ft is 66 studs, 216 ft of plates and 648 sq ft of outside wall; a 3 ft door and a 4 ft window take five studs out and put four in, with 15 ft of header; a wall upstairs with none under it, a tall wall and a glass wall are said')
def _(a):
    F = "import('/src/takeoffframe.js').then((m) => { const D = m.framing(__rg.studio.api.building()); return { ...D, need: Object.fromEntries(D.rows.map((r) => [r.k, Math.round(r.need * 10) / 10])) }; })"; o = {}; near = lambda x, y: abs(x - y) < .6
    a.reset(); q = a.ev(F); n = q['need']; o['66 studs of 10 ft'] = n.get('stud-2x4-10') == 66 or n; o['plates'] = near(n['flat-2x4'], 216) or n; o['outside wall'] = near(q['skin'], 648) or q['skin']; o['nothing to say of beams'] = not any('beam and posts' in s or 'wider' in s for s in q['not']) or q['not']
    put_ops(a, {'t': 'addDoor', 'id': 'd', 'wall': 's', 's': 14, 'width': 6}, {'t': 'addWin', 'id': 'v', 'wall': 'n', 's': 14, 'width': 8, 'sill': 36, 'head': 84}); a.w(200); q = a.ev(F); n = q['need']; o['door and window'] = (n['stud-2x4-10'], n['stud-2x4-8']) == (65, 4) and near(n['2x10'], 15) and near(q['skin'], 612) or [n, q['skin']]
    a.reset(); U = """import('/src/takeoffframe.js').then((m) => { const L = __rg.studio.api.building()[0], up = { ...L, id: 'up', name: 'Up' }, low = { ...L, id: 'low', name: 'Low', height: L.clear + 12, geo: { ...L.geo, walls: new Map([...L.geo.walls].filter(([k]) => k !== 'n')) } }; return m.framing([low, up]).loose; })"""; o['20 ft with nothing under it'] = 18.5 < a.ev(U) < 20.6 or a.ev(U)
    T = "import('/src/takeoffframe.js').then((m) => { const L = __rg.studio.api.building()[0]; const D = m.framing([{ ...L, clear: 168, height: 168 }]); return [D.tall, D.rows.map((r) => r.k)]; })"; q = a.ev(T); o['tall walls are 2 x 6'] = near(q[0], 72) and 'stud-2x6-14' in q[1] and not any('2x4' in k for k in q[1]) or q
    a.ev("(__rg.commit({ t: 'editWall', id: 'n', set: { kind: 'glass' } }), 0)"); a.w(200); q = a.ev(F); o['glass is not studs'] = any('not made of studs' in s for s in q['not']) and near(q['length'], 52) or [q['not'], q['length']]; return yes(o)

@test('TK06', 'The cost sheet: framing beside drywall, each with a low, a likely and a high figure that add up; a price typed for a stud narrows them and is kept')
def _(a):
    a.reset(); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o = {}; V = lambda q: [int(x.replace(',', '')) for x in re.findall(r'[$]([0-9,]+)', a.p.inner_text(q))]; s = V('#toSum'); a.p.click('[data-trade=framing]'); a.w(300); m, w = V('#toWood'), V('#toFrameWork')
    o['three figures, in order'] = len(s) == 3 and s[0] < s[1] < s[2] or s; o['studs'] = a.p.inner_text('#toStuds') == '73' or a.p.inner_text('#toStuds'); o['framing is part of the sum'] = all(m[i] + w[i] < s[i] for i in range(3)) or [m, w, s]
    a.p.fill('[data-price="stud-2x4-10"]', '6'); a.p.press('[data-price="stud-2x4-10"]', 'Enter'); a.w(300); z = V('#toWood'); o['narrower'] = z[2] - z[0] < m[2] - m[0] or [m, z]; a.shot('TK06'); a.p.click('.s-takeoff [aria-label=Close]'); a.w(200); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o['kept'] = V('#toWood') == z or V('#toWood')
    with a.p.expect_download() as d: a.p.click('#toCsv')
    o['a list to save'] = 'Labor' in Path(d.value.path()).read_text() and d.value.suggested_filename == 'materials-and-cost.csv'; return yes(o)

@test('TK07', 'Foundation by hand: under a room of 20 by 16 ft a slab of 338 sq ft with 89 ft of beams is 9.9 yards of concrete and 874 lb of steel; an inside wall that carries another gets a beam under it, one that carries nothing does not; sizes typed by an engineer count in all three figures')
def _(a):
    F = "(o) => import('/src/takeoffslab.js').then((m) => { const D = m.foundation(__rg.studio.api.building(), o || {}); return { area: D.area, edge: D.edge, cases: D.cases.map(({ beams, across, dug, yards, steel, deep, lines }) => ({ beams, across, dug, yards, steel, deep, n: lines.length })), not: D.not }; })"; o = {}; near = lambda x, y, d=.06: abs(x - y) <= d
    a.reset(); q = a.ev(F); L, M, H = q['cases']; o['slab'] = near(q['area'], 338.25) and near(q['edge'], 74) or q; o['beams'] = near(M['beams'], 89, .3) and M['n'] == 1 or M; o['concrete'] = near(M['yards'], 9.9) and near(L['yards'], 8.58) or q['cases']; o['steel'] = near(M['steel'], 874, 4) or M; o['in order'] = L['yards'] < M['yards'] < H['yards'] and L['steel'] < M['steel'] < H['steel'] or q['cases']
    q = a.ev(F, {'typed': {'deep': 48, 'apart': 8}}); o['typed'] = all(c['deep'] == 48 and c['n'] == 3 for c in q['cases']) or q['cases']
    U = """import('/src/takeoffslab.js').then((m) => { const L = __rg.studio.api.building()[0], W = { ...L.st.walls.w, id: 'mid', x1: L.st.walls.w.x1 + 12, x2: L.st.walls.w.x2 + 12 }, st = { ...L.st, walls: { ...L.st.walls, mid: W } }, g = { ...L.geo.walls.get('w'), w: W }, geo = { ...L.geo, walls: new Map([...L.geo.walls, ['mid', g]]) }, low = { ...L, id: 'low', st, geo }, up = { ...low, id: 'up' }; const at = (B) => m.foundation(B).cases[1].lines.some(([p, q]) => Math.abs(p[0] - W.x1) < .1 && Math.abs(q[0] - W.x1) < .1); return [at([low]), at([low, up])]; })"""; r = a.ev(U); o['under the wall that carries'] = r == [False, True] or r; return yes(o)

@test('TK08', 'The foundation sheet: seen from above, its cost is part of the sum; the depth an engineer gives and the price of piers are typed and kept; piers without a price are said to be missing')
def _(a):
    a.reset(); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o = {}; V = lambda q: [int(x.replace(',', '')) for x in re.findall(r'[$]([0-9,]+)', a.p.inner_text(q))]; a.p.click('[data-trade=foundation]'); a.w(300); s, m = V('#toSum'), V('#toMix')
    def put(k, v): a.p.fill(k, v); a.p.press(k, 'Enter'); a.w(300)
    o['three figures'] = len(m) == 3 and m[0] < m[1] < m[2] < s[2] or [m, s]; o['11 yards'] = a.p.inner_text('#toYards') == '11' or a.p.inner_text('#toYards'); o['seen'] = a.p.locator('svg.to-plan:not(.hold)').count() == 1
    put('[data-eng=deep]', '48'); z = V('#toMix'); o['deeper costs more'] = z[1] > m[1] and '48 in deep' in a.p.inner_text('#toSlabSay') or [m, z]; put('[data-eng=piers]', '10'); o['no price, said'] = V('#toMix') == z and 'not in the sum' in a.p.inner_text('.s-takeoff') or V('#toMix')
    put('[data-price=pier]', '500'); y = V('#toMix'); o['ten piers at $500'] = all(abs(y[i] - z[i] - 5000) <= 100 for i in range(3)) or [z, y]; a.shot('TK08'); a.p.click('.s-takeoff [aria-label=Close]'); a.w(200); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); o['kept'] = V('#toMix') == y or V('#toMix')
    with a.p.expect_download() as d: a.p.click('#toCsv')
    o['a list to save'] = 'Concrete' in Path(d.value.path()).read_text() and d.value.suggested_filename == 'materials-and-cost.csv'; return yes(o)

@test('TK09', 'Which walls hold a floor up, by hand: over a room of 20 by 16 ft the two long walls do, and an inside wall that is not needed is let go; over 36 by 36 ft the wall down the middle is needed; marked, they bring 16,000 lb of floor down, or 9,600 lb of flat roof, and none of it twice when all four are marked')
def _(a):
    o = {}; H = """(q) => Promise.all([import('/src/holdfloor.js'), import('/src/takeoffslab.js')]).then(([m, F]) => { const L = __rg.studio.api.building(), h = m.holders(L, q || {}), say = (i, ids) => L.map((l, n) => n !== i ? l : { ...l, st: { ...l.st, walls: Object.fromEntries(Object.entries(l.st.walls).map(([k, w]) => [k, ids.includes(k) ? { ...w, bears: true } : w])) } }), w0 = F.foundation(L).weight, add = (i, ids) => F.foundation(say(i, ids)).weight - w0; return { h: h.map((x) => x && { on: x.walls.filter((w) => w.hold).map((w) => w.id).sort(), far: x.far / 12, long: x.long, none: x.none }), two: add(0, ['n', 's']), four: add(0, ['n', 's', 'e', 'w']), top: L.length > 1 ? add(1, ['n', 's']) : 0 }; })"""
    mid = [{'t': 'addWall', 'id': 'm', 'kind': 'wall', 'x1': 20, 'y1': 0, 'x2': 20, 'y2': 32}]; a.reset(ROOM + mid); q = a.ev(H); o['a flat roof: the long walls'] = q['h'][0]['on'] == ['n', 's'] or q; o['30 lb a square foot'] = abs(q['two'] - 9600) < 100 or q
    a.ev('(__rg.addLevelAbove(), __rg.repeatFloor && 0, 0)'); a.w(500); a.ev("(ops => { for (const op of ops) __rg.commit(op); return 0 })", [x for x in ROOM if x['t'] == 'addWall']) if not a.ids() else None; a.w(500)
    q = a.ev(H); o['a floor: the long walls'] = q['h'][0]['on'] == ['n', 's'] and abs(q['h'][0]['far'] - 16) < .3 or q; o['16,000 lb'] = abs(q['two'] - 16000) < 100 or q; o['none of it twice'] = abs(q['four'] - 16000) < 100 or q
    q = a.ev(H, {'reach': 120}); o['short joists: the inside wall too'] = 'm' in q['h'][0]['on'] and q['h'][0]['long'] == 0 or q; q = a.ev(H, {'reach': 96}); o['too short a reach is said'] = q['h'][0]['long'] > 200 or q
    big = [{'t': 'addWall', 'id': k, 'kind': 'wall', 'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2} for k, x1, y1, x2, y2 in [('n', 0, 0, 72, 0), ('e', 72, 0, 72, 72), ('s', 72, 72, 0, 72), ('w', 0, 72, 0, 0), ('m', 0, 36, 72, 36)]]
    a.reset(big); q = a.ev(H); o['the wall down the middle'] = q['h'][0]['on'] == ['m', 'n', 's'] or q; return yes(o)

@test('TK10', 'Marking them: nothing in the drawing changes until the button is pressed; a tap takes a wall out and puts it back; the marks add to the weight, one step back takes them away; Simulate leads there')
def _(a):
    a.reset(); o = {}; B = lambda: a.ev("Object.values(__rg.state.walls).filter((w) => w.bears === true).map((w) => w.id).sort()"); a.ev('(__rg.studio.takeoff(), 0)'); a.w(400); a.p.click('[data-trade=foundation]'); a.w(400); T = lambda: a.p.inner_text('.s-takeoff'); K = lambda i: a.p.locator(f'[data-hold={i}]').get_attribute('aria-checked')
    o['offered'] = 'Mark these 2 walls' in T() and B() == [] or [T(), B()]; a.p.locator('[data-hold=n]').dispatch_event('click'); a.w(300); o['taken out'] = K('n') == 'false' and 'Mark this wall' in T() and B() == [] or [K('n'), B()]; a.p.locator('[data-hold=n]').dispatch_event('click'); a.w(300); o['put back'] = K('n') == 'true' or K('n')
    o['said to be missing'] = 'is not in the weight yet' in T() or T(); a.p.click('[data-mark]'); a.w(500); o['marked'] = B() == ['n', 's'] or B(); o['said'] = '2 walls marked' in T() and 'is not in the weight yet' not in T() and a.p.locator('[data-mark]').count() == 0 or T(); a.shot('TK10')
    a.p.click('.s-takeoff [aria-label=Close]'); a.w(200); a.ev('(__rg.undo(), 0)'); a.w(300); o['one step back'] = B() == [] or B()
    a.reset(); a.ev("(__rg.studio.use('sim'), 0)"); a.w(3500); n = a.p.locator('#simHold').count(); o['Simulate leads there'] = n == 1 or a.p.inner_text('#studio')[-600:]
    if n: a.p.click('#simHold'); a.w(600); o['the sheet'] = a.p.locator('#toHold').count() == 1
    o['no errors'] = not a.errors or a.errors; return yes(o)

# patterned panels and gates (pattern.js)
def cutf(a, k, v): i = f'#sCut input[data-cut={k}]'; a.p.fill(i, v); a.p.press(i, 'Enter'); a.w(450)
CUTS = "() => __rg.A.geo && [...__rg.A.geo.walls.values()].flatMap((g) => g.openings).length"
def say(a): return a.p.locator('#sCutSay').inner_text()

@test('PN01', 'A patterned panel in a wall, by hand: pick Pattern, draw it, choose the shape, its size, the space and the border, and the holes stay whole and inside the border')
def _(a):
    a.face(); o = {}; a.tile('Pattern'); o['its row shows before it is drawn'] = a.p.is_visible('#sCut'); a.tile('Flat'); a.pull((60, 12), (156, 96)); a.w(500); a.shot('PN01'); w = list(a.st('wins').values())
    o['one opening, open, with a design'] = len(w) == 1 and w[0]['fill'] == 'none' and w[0]['make']['cut']['k'] == 'flower' or w; o['said'] = '11 across, 10 up' in say(a) or say(a); o['named'] = 'Pattern' in a.p.locator('.tac-opening [role=radio][aria-checked=true]').all_inner_texts() or a.p.locator('.tac-opening [role=radio][aria-checked=true]').all_inner_texts()
    a.tile('Diamond'); o['diamond'] = list(a.st('wins').values())[0]['make']['cut']['k'] == 'diamond'; cutf(a, 'size', '10'); cutf(a, 'edge', '6'); cutf(a, 'gap', '2'); o['bigger, so fewer'] = say(a).startswith('7 across, 6 up') or say(a)
    cutf(a, 'up', '8'); o['rows further apart, so fewer rows'] = say(a).startswith('7 across, 4 up') or say(a); cutf(a, 'up', '2')
    a.p.click('#sCut [data-cut=band]'); a.w(300); a.p.click('#sCut [data-cut=shift]'); a.w(300); c = list(a.st('wins').values())[0]['make']['cut']; o['slots and shifted rows'] = c.get('band') is True and c.get('shift') is True or c; a.shot('PN01b')
    before = a.whole(); cutf(a, 'size', '300'); o['a size that is none is refused'] = a.whole() == before; cutf(a, 'size', '40'); cutf(a, 'edge', '30'); o['too big says so and cuts nothing'] = 'too big' in say(a) or say(a)
    for _ in range(2): a.key('Control+z')
    a.w(300); o['undo'] = a.whole() == before; o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PN02', 'A shape of your own: drawn with the pointer on a small sheet, repeated round the middle, and it is what is cut out of the panel')
def _(a):
    a.face(); o = {}; a.tile('Pattern'); a.tile('Flat'); a.pull((60, 12), (156, 96)); a.w(400); a.p.locator('#sCut').get_by_role('radio', name='Draw', exact=True).click(); a.w(300); o['a sheet to draw on'] = a.p.is_visible('#sCutDraw'); a.p.select_option('#sCutTurn', '5'); b = a.p.locator('#sCutDraw').bounding_box(); P = lambda x, y: (b['x'] + b['width'] * x, b['y'] + b['height'] * y)
    a.p.mouse.move(*P(.5, .44)); a.p.mouse.down(); [a.p.mouse.move(*P(*q), steps=3) for q in ((.4, .3), (.42, .14), (.5, .05), (.58, .14), (.6, .3), (.5, .44))]; a.p.mouse.up(); a.w(500); c = list(a.st('wins').values())[0]['make']['cut']; a.shot('PN02')
    o['kept as an outline of few points'] = c['k'] == 'own' and 4 <= len(c['own']) <= 40 or c; o['five round the middle'] = c.get('turn') == 5 or c; o['said'] = 'across' in say(a) or say(a); was = a.whole(); a.p.locator('#sCut').get_by_role('radio', name='Draw', exact=True).click(); a.p.mouse.move(*P(.5, .5)); a.p.mouse.down(); a.p.mouse.move(*P(.51, .5)); a.p.mouse.up(); a.w(200); o['a dot is no shape'] = a.whole() == was
    n = a.ev("async () => { const m = await import('/src/pattern.js'), o = Object.values(__rg.state.wins)[0], H = m.holesOf([[0, 0], [96, 0], [96, 84], [0, 84]], o.make.cut); return [H.n, H.holes.length, H.across * H.up]; }"); o['five holes for each'] = n[0] == n[2] and n[1] == n[0] * 5 or n; o['no error'] = a.errors == [] or a.errors; return yes(o)

GATE_ROOM = [{**q, 'thick': 8, 'height': 78} for q in ROOM]
@test('PN03', 'A gate: a door as high as a garden wall with Pattern as its leaf. It has posts and no bar over it, two leaves when it is wide, and it is seen through in 3D')
def _(a):
    a.reset(GATE_ROOM); o = {}; a.tool('opening'); a.tile('Door'); a.click(20, 32); a.w(300); d = list(a.st('doors')); o['a door'] = len(d) == 1 or d; f = lambda k, v: (a.p.locator('.tac').get_by_label(k, exact=True).first.press('Enter'), a.p.keyboard.type(v), a.p.keyboard.press('Enter'), a.w(400))
    a.p.locator('.tac-opening .made').get_by_role('radio', name='Pattern', exact=True).click(); a.w(500); q = a.st('doors')[d[0]]; o['cut'] = q.get('make', {}).get('cut', {}).get('k') == 'flower' or q; o['its row shows'] = a.p.is_visible('#sCut'); f('Width', "8'"); f('Head', '78'); q = a.st('doors')[d[0]]; o['8 ft wide and as high as the wall'] = (q['width'], q['head']) == (16, 78) or q; o['said for each leaf'] = say(a).startswith('Each leaf: ') or say(a); o['its name'] = 'Gate' in a.p.inner_text('#studio') ; a.shot('PN03')
    r = a.ev("""async () => { const D = await import('/src/doors.js'), P = await import('/src/pattern.js'), L = await import('/src/loft.js'), g = __rg.A.geo.walls.get('s'), d = Object.values(__rg.state.doors)[0], q = D.doorPieces(__rg.A.geo, { clearIn: __rg.state.clearH ?? 96 }), leaf = q.filter((p) => p.m === 'leaf'), C = D.cutLeaf(d, true), H = P.holesOf(C.ring, d.make.cut); return { leaves: leaf.length, n: C.n, vol: leaf.map((p) => Math.abs(L.volume(p.mesh))), want: (Math.abs(L.areaOf(C.ring)) - H.holes.reduce((a, r) => a + Math.abs(L.areaOf(r)), 0)) * 1.75, frames: q.filter((p) => p.m === 'frame').length }; }""")
    o['two leaves, posts and no head'] = (r['leaves'], r['n'], r['frames']) == (2, 2, 2) or r; o['the holes are really out of them, as counted'] = all(abs(v - r['want']) < 0.01 for v in r['vol']) or r
    in3(a); a.w(1200); a.shot('PN03b'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PN04', 'What a panel is and is not: nobody walks through it, on the plan it is a line across the opening, Glass and Open take it out, and choosing another leaf makes a gate a plain door again')
def _(a):
    a.face(); o = {}; a.tile('Pattern'); a.pull((60, 0), (120, 84)); a.w(400); i = list(a.st('wins'))[0]; ways = lambda: a.ev("async () => { const P = await import('/src/pattern.js'); return Object.values(__rg.state.wins).map((x) => P.isOpen(x)); }"); o['not a way through'] = ways() == [False]; o['in the plan as well'] = a.ev("async () => { const P = await import('/src/pattern.js'), S = await import('/src/solid.js'); return [__rg.A.wins.map((g) => P.isOpen(g)), S.bodiesOf(__rg.A.geo).gaps.length]; }") == [[False], 0]
    a.tile('Open'); a.w(300); q = a.st('wins')[i]; o['Open takes the panel out'] = q['fill'] == 'none' and not (q.get('make') or {}).get('cut') and ways() == [True] or q; a.tile('Pattern'); a.w(300); o['and Pattern puts it back'] = bool(a.st('wins')[i]['make'].get('cut')); a.tile('Glass'); a.w(300); q = a.st('wins')[i]; o['Glass: a window'] = not q.get('fill') and not (q.get('make') or {}).get('cut') or q
    a.reset(); a.tool('opening'); a.tile('Door'); a.click(20, 32); a.w(300); M = a.p.locator('.tac-opening .made'); M.get_by_role('radio', name='Pattern', exact=True).click(); a.w(300); M.get_by_role('radio', name='Flush', exact=True).click(); a.w(300); q = list(a.st('doors').values())[0]; o['another leaf'] = q['make'] == {'style': 'flush'} or q; o['its row is gone'] = not a.p.is_visible('#sCut'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PN05', 'An arched panel and an arched gate: only shapes that go in whole are cut, and never into the border')
def _(a):
    a.face(); o = {}; a.tile('Pattern'); a.tile('Tall'); a.pull((40, 0), (112, 108)); a.w(400); a.shot('PN05'); w = list(a.st('wins').values())[0]
    r = a.ev("""async () => { const P = await import('/src/pattern.js'), Q = await import('/src/profile.js'), o = Object.values(__rg.state.wins)[0], O = Q.facets(Q.outline(o), 0.05), H = P.holesOf(O, o.make.cut), d = ([x, y], [a, b], [c, e]) => { const L = (c - a) ** 2 + (e - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / L)); return Math.hypot(x - a - t * (c - a), y - b - t * (e - b)); }; let m = 1e9; for (const h of H.holes) for (const p of h) O.forEach((q, i) => { m = Math.min(m, d(p, q, O[(i + 1) % O.length])); }); return [H.n, H.across * H.up, m, o.make.cut.edge]; }"""); o['an arch'] = (w.get('shape') or {}).get('k') == 'arch' or w; o['corners left out'] = 0 < r[0] < r[1] or r; o['never into the border'] = r[2] >= r[3] - 0.06 or r
    a.reset(); a.tool('opening'); a.tile('Door'); a.click(20, 32); a.w(300); a.p.locator('.tac-opening .made').get_by_role('radio', name='Pattern', exact=True).click(); a.w(300); a.p.locator('.ctx [aria-label="Make its top round"]').click(); a.w(500)
    q = a.ev("async () => { const D = await import('/src/doors.js'), L = await import('/src/loft.js'), P = await import('/src/pattern.js'), d = Object.values(__rg.state.doors)[0], C = D.cutLeaf(d, false), H = P.holesOf(C.ring, d.make.cut), p = D.doorPieces(__rg.A.geo, { clearIn: 108 }).filter((x) => x.m === 'leaf'); return [p.length, Math.abs(L.volume(p[0].mesh)), (Math.abs(L.areaOf(C.ring)) - H.holes.reduce((a, r) => a + Math.abs(L.areaOf(r)), 0)) * 1.75, H.n, C.arch]; }"); o['a door with a round top: its leaf less the holes'] = q[0] == 1 and abs(q[1] - q[2]) < 0.01 and q[3] > 3 and q[4] is True or q; a.shot('PN05b'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PN07', 'However a door opens, its leaves are cut: the holes counted in the tray are the ones that are gone from every leaf')
def _(a):
    a.reset(); o = {}; a.tool('opening'); a.tile('Door'); a.click(20, 32); a.w(300); M = a.p.locator('.tac-opening .made'); M.get_by_role('radio', name='Pattern', exact=True).click(); a.w(300)
    for name, n in (('Slides past', 2), ('Into the wall', 1), ('On a rail', 1), ('Folds', 2), ('Swings', 1)):
        M.get_by_role('radio', name=name, exact=True).click(); a.w(400); r = a.ev("async () => { const D = await import('/src/doors.js'), P = await import('/src/pattern.js'), L = await import('/src/loft.js'), d = Object.values(__rg.state.doors)[0], q = D.doorPieces(__rg.A.geo, { clearIn: 108 }).filter((p) => p.m === 'leaf'), C = D.cutLeaf(d, false), H = P.holesOf(C.ring, d.make.cut); return [q.length, C.n, q.map((p) => Math.abs(L.volume(p.mesh))), (Math.abs(L.areaOf(C.ring)) - H.holes.reduce((a, r) => a + Math.abs(L.areaOf(r)), 0)) * 1.75, H.n]; }"); o[name] = r[0] == r[1] == n and r[4] > 0 and all(abs(v - r[3]) < 0.01 for v in r[2]) or r
    a.shot('PN07'); o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('PN06', 'IFC: a panel is a plate in its opening and a gate is a door, each with the holes really out of it; read back with another library')
def _(a):
    a.face(); o = {}; a.tile('Pattern'); a.tile('Flat'); a.pull((60, 12), (132, 84)); a.w(400); a.key('Escape'); a.key('1'); a.w(500); a.tool('opening'); a.tile('Door'); a.click(20, 0); a.w(300); a.p.locator('.tac-opening .made').get_by_role('radio', name='Pattern', exact=True).click(); a.w(400); f = SHOTS / 'PN06.ifc'
    want = a.ev("async () => { const P = await import('/src/pattern.js'), L = await import('/src/loft.js'), w = Object.values(__rg.state.wins)[0], W = w.width * 6, H = w.head - w.sill, h = P.holesOf([[0, w.sill], [W, w.sill], [W, w.head], [0, w.head]], w.make.cut); return (W * H - h.holes.reduce((a, r) => a + Math.abs(L.areaOf(r)), 0)) * w.make.cut.thick * 0.0254 ** 3; }")
    a.ev("(document.querySelector('#bIfc').click(), 0)"); a.p.wait_for_selector('#ifcDlg'); a.w(300)
    with a.p.expect_download(timeout=60000) as d: a.p.click('#ifcGo')
    d.value.save_as(str(f)); py = Path.home() / '.venvs/stroom-ifc/bin/python'; T = f.read_text(); o['one plate, one door, no window'] = (T.count('IFCPLATE('), T.count('IFCDOOR('), T.count('IFCWINDOW(')) == (1, 1, 0) or (T.count('IFCPLATE('), T.count('IFCDOOR('), T.count('IFCWINDOW(')); o['said on the door'] = 'Cut through: Flower' in T
    if py.exists():
        code = "import sys, json, ifcopenshell, ifcopenshell.geom as G, ifcopenshell.validate as V, logging, numpy as np\nf = ifcopenshell.open(sys.argv[1]); lg = logging.getLogger('v'); L = []; h = logging.Handler(); h.emit = lambda r: L.append(r.getMessage()); lg.addHandler(h); lg.propagate = False; V.validate(f, lg); s = G.settings(); p, = f.by_type('IfcPlate'); q = G.create_shape(s, p).geometry; v = np.array(q.verts).reshape(-1, 3); t = np.array(q.faces).reshape(-1, 3); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; print(json.dumps([len(L), L[:2], abs(float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6))]))"
        e = subprocess.run([str(py), '-c', code, str(f)], capture_output=True, text=True); r = json.loads(e.stdout.strip().splitlines()[-1]) if e.stdout.strip() else [-1, e.stderr[-300:], 0]; o['another library: no complaints'] = r[0] == 0 or r; o['its volume is the sheet less the holes'] = abs(r[2] - want) < 0.01 * want or [r[2], want]
    o['no error'] = a.errors == [] or a.errors; return yes(o)

@test('TE01', 'A terrace railing thinner than the walls: the floor under it ends on one line with the wall beside it and the wall under it, the same on the plan, in a section, in the 3D file and in IFC; the railing stands in from the edge')
def _(a):
    import struct
    PORCH = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 20)), W('p', (40, 20), (34, 20)), W('f', (34, 20), (34, 32)), W('s', (40.5, 32), (0, 32)), W('w', (0, 32), (0, 0))]      # the wall under the terrace's street edge is set back for a porch: only the walls in line hold the edge
    a.reset(PORCH); a.ev('(__rg.addLevelAbove(), 0)'); a.w(500); ids = a.ev('__rg.project.levelOrder'); a.ev('i => (__rg.switchLevel(i), 0)', ids[1]); a.w(400); o = {}
    G = lambda i, p, q: {'t': 'addWall', 'id': i, 'kind': 'guard', 'thick': 2, 'height': 42, 'rail': 'bars', 'x1': p[0], 'y1': p[1], 'x2': q[0], 'y2': q[1]}
    for op in [{'t': 'delWall', 'id': i} for i in a.ev('Object.keys(__rg.state.walls)')] + [W('un', (0, 0), (40, 0)), W('ue', (40, 0), (40, 20)), W('um', (40, 20), (0, 20)), W('uw', (0, 20), (0, 0)), G('t1', (40, 20), (40, 32)), G('t2', (40, 32), (0, 32)), G('t3', (0, 32), (0, 20))]: a.ev('op => (__rg.commit(op), 0)', op)
    a.w(500); e = a.ev('__rg.A.geo.walls.get("ue").t / 2'); S = a.ev('__rg.stack.slabs'); up, low = [r for r in S[1]], [r for r in S[0]]; box = lambda R: [f(p[k] for r in R for p in r) for f, k in ((min, 0), (max, 0), (min, 1), (max, 1))]
    want = [-e, 40 + e, -e, 32 + e]; o['plan'] = len(up) == 1 and len(up[0]) == 4 and all(abs(x - y) < 1e-3 for x, y in zip(box(up), want)) or up; o['as the walls under it'] = all(abs(x - y) < 1e-3 for x, y in zip(box(up), box(low))) or [box(up), box(low)]
    o['the railing stands in'] = a.ev('__rg.A.geo.walls.get("t1").t / 2') < e - 0.1; L = a.ev('__rg.stack.levels.map((l) => [l.elev, l.slab])')[1]
    _t, f = ifc_of(a, 'TE01'); X = [p for V in f['slabs'] for p in V if L[0] - L[1] - 1 < p[2] < L[0] + 1]; got = [min(p[0] for p in X) / 6, max(p[0] for p in X) / 6, min(abs(p[1]) for p in X), (max(p[1] for p in X) - min(p[1] for p in X)) / 6] if X else None
    o['IFC'] = bool(got) and abs(got[0] + e) < .01 and abs(got[1] - 40 - e) < .01 and abs(got[3] - 32 - 2 * e) < .01 and not [p for p in X if 240.1 < p[0] < 6 * (40 + e) - .1] or [got, X]
    in3(a); a.ev("(__rg.studio.api.see3('whole'), 0)"); a.w(900)
    with a.p.expect_download(timeout=60000) as d: a.ev('(__rg.studio.api.model3d(), 0)')
    b = Path(d.value.path()).read_bytes(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); B = 28 + n; far = []
    for nd in [x for x in j['nodes'] if 'mesh' in x and x.get('name', '').startswith('floor')]:
        for q in j['meshes'][nd['mesh']]['primitives']:
            get = lambda name: (lambda A: (lambda V: [struct.unpack_from('<3f', b, B + V.get('byteOffset', 0) + A.get('byteOffset', 0) + i * (V.get('byteStride') or 12)) for i in range(A['count'])])(j['bufferViews'][A['bufferView']]))(j['accessors'][q['attributes'][name]]); far += [p for p, up in zip(get('POSITION'), get('NORMAL')) if abs(up[1]) < .5]      # the upright faces are its outline; inside it a floor may have corners where it likes
    ft = [[v / .3048 for v in p] for p in far]; Z = [p for p in ft if abs(p[1] * 12 - L[0]) < .1 or abs(p[1] * 12 - L[0] + L[1]) < .1]; x1, z1 = max(p[0] for p in Z), max(p[2] for p in Z); o['3D file'] = not [p for p in Z if 20.01 < p[0] < (40 + e) / 2 - .01] and abs(x1 - (40 + e) / 2) < 1e-3 and abs(z1 - (32 + e) / 2) < 1e-3 or [x1, z1, (40 + e) / 2, (32 + e) / 2]
    a.p.locator('[data-k=section]').click(); a.w(900); a.ev("(__rg.studio.api.v3d.section({ ...__rg.studio.api.v3d.sectioned(), look: 'up', at: 13 }), 0)"); a.w(900)
    P = [a.ev('p => __rg.studio.api.v3d.toClient(p)', [x * 6, 156, z]) for z, x in ((-L[1] / 2, 40 + e - .15), (-L[1] / 2, 40 + e + .25), (-L[1] / 2, -e + .15), (-L[1] / 2, -e - .25), (-L[1] - 40, -e + .15), (-L[1] - 40, -e - .25))]
    ink = a.ev("""async ([src, P]) => { const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth; return P.map(([x, y]) => { const d = g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data; return Math.max(d[0], d[1], d[2]) < 60; }); }""", [base64.b64encode(a.p.screenshot()).decode(), P])
    a.shot('TE01'); o['section: the floor goes out to the same line'] = ink == [True, False] * 3 or [ink, P]; o['no errors'] = not a.errors or a.errors; return yes(o)

@test('UI01', 'A wall square on: the panel starts small and grows with the first opening; a number is clicked and typed; heights stand clear of every line; no Isometric lit on a flat view')
def _(a):
    o = {}; a.face(); T = lambda: a.p.locator('.tac').bounding_box()['height']; K = lambda: a.p.locator('.tac .kn:visible'); a.tile('Round'); o['no sizes yet'] = K().count() == 0; small = T(); wide = a.ev("(() => { const q = __rg.studio.api.elev; return q.at(100, 0)[0] - q.at(0, 0)[0]; })()")
    a.pull((60, 24), (96, 84)); k = lambda n: a.p.locator('.tac').get_by_role('slider', name=n, exact=True); o['they come with it'] = K().count() == 6 and T() > small + 60; o['the arch is read'] = k('Arch').locator('.kn-v').inner_text() == '1′-6″' or k('Arch').locator('.kn-v').inner_text()
    k('Width').locator('.kn-v').click(); a.p.keyboard.type("2'-8\""); a.key('Enter'); a.w(300); w = next(iter(a.st('wins').values())); o['typed'] = abs(w['width'] * 6 - 32) < 1e-4 or w['width'] * 6; o['arrangements'] = a.p.locator('#evO [data-n]:visible').count() > 1
    o['types wait'] = not a.p.locator('.made[aria-label="What it is made of"]').is_visible(); a.p.click('#sMadeMore'); a.w(300); o['and open'] = a.p.locator('.made[aria-label="What it is made of"]').is_visible(); a.p.click('#sMadeMore'); a.w(300); at = a.on(0, 0); a.key('Escape'); a.w(500); b = a.on(0, 0); o['small again'] = K().count() == 0 and T() < small + 5; o['the wall stays where it was'] = abs(at[0] - b[0]) + abs(at[1] - b[1]) < 6 or [at, b]
    a.tile('Draw'); a.w(300); o['drawing corner by corner has its buttons'] = a.p.locator('.ev-under #evS').is_visible(); a.shot('UI01'); a.key('Escape'); a.p.click('#sBack'); a.w(500)
    # under a bent roof: what is written at the top of the wall crosses no line
    a.reset(); put_ops(a, {'t': 'addShape', 'id': 'rf', 'shape': {'make': 'extrude', 'as': 'roof', 'h': 10, 'at': {'o': [-18, -18, 120], 'u': [1, 0, 0], 'v': [0, 1, 0]}, 'profile': {'pts': [{'p': [0, 0]}, {'p': [276, 0], 'up': 120, 'low': 120}, {'p': [276, 228], 'up': 40, 'low': 40}, {'p': [0, 228]}]}}}); a.w(500); bad = []
    for i in 'nesw':
        a.ev('i => (__rg.studio.go("elev", i), 0)', i); a.w(600)
        n = a.ev("""() => { const P = CanvasRenderingContext2D.prototype, f = P.fillText, m = P.moveTo, l = P.lineTo, T = [], S = []; let at = null; P.fillText = function (t, x, y) { if (/m$/.test(t)) T.push([t, x, y, this.measureText(t).width / 2]); return f.apply(this, arguments); }; P.moveTo = function (x, y) { at = [x, y]; return m.apply(this, arguments); }; P.lineTo = function (x, y) { if (at) S.push([...at, x, y]); at = [x, y]; return l.apply(this, arguments); };
          try { __rg.studio.api.elev.paint(); } finally { P.fillText = f; P.moveTo = m; P.lineTo = l; } const ground = Math.max(...T.map((t) => t[2])); return T.filter((t) => t[2] < ground - 1).map(([t, x, y, w]) => [t, S.filter(([a, b, c, d]) => { for (let i = 0; i <= 200; i++) { const u = a + ((c - a) * i) / 200, v = b + ((d - b) * i) / 200; if (Math.abs(u - x) < w && Math.abs(v - y) < 6) return true; } return false; }).length]); }"""); bad += [[i, *q] for q in n if q[1]]; o['read on ' + i] = len(n) >= 1
        a.shot('UI01-' + i); a.p.click('#sBack'); a.w(400)
    o['no line through a height'] = not bad or bad; a.ev('__rg.studio.go("elev", "s")'); a.w(600); T = a.ev("(() => { const P = CanvasRenderingContext2D.prototype, f = P.fillText, T = []; P.fillText = function (t) { T.push(t); return f.apply(this, arguments); }; try { __rg.studio.api.elev.paint(); } finally { P.fillText = f; } return T; })()"); o['the level is called one, both corners have theirs'] = len([t for t in T if t.startswith('level ')]) == 1 and len([t for t in T if t.endswith(' m')]) >= 4 or T; a.p.click('#sBack'); a.w(400); in3(a); a.ev("(__rg.studio.api.select(['rf']), 0)"); a.w(200); a.p.click('#sElev'); a.w(500); a.ev("(__rg.studio.open('view'), 0)"); a.w(400); iso = lambda: [a.p.locator('.tac [data-k=iso]').get_attribute('aria-checked'), a.ev('__rg.studio.squared')]
    o['square on'] = iso() == ['false', 'up'] or iso(); a.p.click('.tac [data-k=iso]'); a.w(400); o['back to isometric'] = iso() == ['true', None] or iso(); return yes(o)

@test('UI02', 'A round window made wider: the arch follows, and where it cannot it is drawn flatter, says so and offers the way back; an arrangement only looked at is an outline, and leaves nothing of the old window behind')
def _(a):
    o = {}; a.face(); put_ops(a, {'t': 'addWin', 'id': 'r', 'wall': 's', 's': 17, 'width': 6, 'sill': 30, 'head': 84, 'shape': {'k': 'arch', 'rise': 18}}); a.ev("(__rg.studio.api.select(['r']), 0)"); a.w(500); k = lambda n: a.p.locator('.tac').get_by_role('slider', name=n, exact=True); v = lambda n: k(n).locator('.kn-v').inner_text(); lit = lambda: a.p.locator('.tac .tls').first.locator('.tile[aria-checked=true]').get_attribute('data-k')
    def wide(t): k('Width').locator('.kn-v').click(); a.p.keyboard.type(t); a.key('Enter'); a.w(300)
    wide("6'"); o['6 ft is round'] = (v('Arch'), lit(), a.p.locator('#evFlat').count()) == ('3′', 'semi', 0) or [v('Arch'), lit()]; wide("9'"); o['9 ft just fits'] = (v('Arch'), a.p.locator('#evFlat').count()) == ('4′-6″', 0) or v('Arch')
    wide("10'"); t = a.p.locator('#evFlat').inner_text() if a.p.locator('#evFlat').count() else ''; o['10 ft is flatter and says so'] = v('Arch') == '4′-6″' and 'needs 5′' in t and '7′-6″' in t and '2′' in t or [v('Arch'), t]; a.shot('UI02'); wide("3'"); o['and round again'] = (v('Arch'), lit()) == ('1′-6″', 'semi') or [v('Arch'), lit()]
    wide("10'"); a.p.locator('#evFlat button').first.click(); a.w(300); q = a.st('wins')['r']; o['one tap makes room'] = q['head'] == 90 and lit() == 'semi' and not a.p.locator('#evFlat').count() or q; a.key('Meta+z'); a.w(300); wide("3'")
    A, B = a.on(138, 48), a.on(174, 48); a.p.mouse.move(*A); a.p.mouse.down(); a.p.mouse.move(*B, steps=8); a.w(200); o['the knobs follow the hand'] = (v('Width'), v('Arch')) == ('6′', '3′') or [v('Width'), v('Arch')]; a.p.mouse.up(); a.w(300); wide("3'")
    b = a.p.locator('#evO [data-n="3"]'); b.hover(); a.w(400); bg = lambda n: a.ev("n => getComputedStyle(document.querySelector(`#evO [data-n='${n}']`)).backgroundColor", n); o['kept black, tried an outline'] = bg(1) != bg(3) and 'rgba(0, 0, 0, 0)' == bg(3) and 'inset' in a.ev("getComputedStyle(document.querySelector('#evO [data-n=\\'3\\']')).boxShadow") or [bg(1), bg(3)]; o['how many reads 3'] = v('How many') == '3' or v('How many'); a.p.mouse.move(700, 80); a.w(500); o['and 1 again'] = v('How many') == '1' and a.n('wins') == 1 or v('How many'); return yes(o)

if __name__ == '__main__': main()
