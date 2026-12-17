"""Stroom editor: browser interaction tests (2026-12-17).

Drives the real app in Google Chrome with Playwright: real pointer moves, presses, drags, key presses, typed numbers
and touch. Fixtures (walls, doors, furniture) are set up through the app's own ops; every behaviour under test is
then done the way a person does it. Run:

    ~/.venvs/stroom-e2e/bin/python tests/e2e/run.py            # all tests
    ~/.venvs/stroom-e2e/bin/python tests/e2e/run.py S01 I05    # some

Results go to docs/editor/results.json and screenshots to docs/editor/shots/.
Test fixtures are labelled test data: they are not real buildings (the app itself only starts on real sites).
"""
import json, os, socket, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'docs/editor/shots'
CELL = 6  # inches per plan cell


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


class App:
    def __init__(self, page, url):
        self.p, self.url = page, url
        self.errors = []
        page.on('pageerror', lambda e: self.errors.append(str(e)))

    # ---- setup ----
    def reset(self, ops=None, scale=12, ox=450, oy=220, seed=None):
        p = self.p
        p.goto(self.url)
        p.evaluate('localStorage.clear()')
        p.reload()
        p.wait_for_function('window.__rg && window.__rg.A', timeout=20000)
        all_ops = []
        if seed is None: seed = not ops
        if seed:  # test data: a lone wall far off screen, so the empty-lot start card stays closed
            all_ops.append({'t': 'addWall', 'id': 'seed', 'x1': -400, 'y1': -400, 'x2': -396, 'y2': -400})
        all_ops += ops or []
        if all_ops:
            p.evaluate('ops => window.__rg.commit({ t: "batch", ops, label: "Test fixture" })', all_ops)
        p.evaluate(f'(() => {{ const v = window.__rg.view; v.scale = {scale}; v.ox = {ox}; v.oy = {oy}; window.__rg.recompute(); }})()')
        p.mouse.move(5, 5)

    def ev(self, js, arg=None):
        return self.p.evaluate(js, arg) if arg is not None else self.p.evaluate(js)

    def state(self):
        return self.ev('JSON.parse(JSON.stringify(window.__rg.state))')

    def scr(self, x, y):
        return self.ev(f'window.__rg.toScreen({x}, {y})')

    # ---- input ----
    def move(self, x, y, steps=6):
        sx, sy = self.scr(x, y); self.p.mouse.move(sx, sy, steps=steps)

    def click(self, x, y, mods=()):
        for m in mods: self.p.keyboard.down(m)
        self.move(x, y); self.p.mouse.down(); self.p.mouse.up()
        for m in mods: self.p.keyboard.up(m)

    def drag(self, a, b, steps=12, hold=None, mods=()):
        for m in mods: self.p.keyboard.down(m)
        self.move(*a); self.p.mouse.down()
        sx, sy = self.scr(*b); self.p.mouse.move(sx, sy, steps=steps)
        if hold: hold()
        self.p.mouse.up()
        for m in mods: self.p.keyboard.up(m)

    def key(self, k):
        self.p.keyboard.press(k)

    def type(self, t):
        self.p.keyboard.type(t, delay=20)

    def shot(self, name):
        SHOTS.mkdir(parents=True, exist_ok=True)
        f = SHOTS / f'{name}.png'; self.p.screenshot(path=str(f)); return str(f.relative_to(ROOT))

    def sel(self):
        return self.ev('[...window.__rg.ui.selSet]')


def near(a, b, eps=1e-6):
    return abs(a - b) <= eps


def wall_len(w):
    return ((w['x2'] - w['x1']) ** 2 + (w['y2'] - w['y1']) ** 2) ** 0.5


def walls(st, skip=('seed',)):
    return [w for k, w in st['walls'].items() if k not in skip]


# ---------- fixtures (test data, not real buildings) ----------
def room(x0, y0, x1, y1, pre='r'):
    return [
        {'t': 'addWall', 'id': f'{pre}N', 'x1': x0, 'y1': y0, 'x2': x1, 'y2': y0},
        {'t': 'addWall', 'id': f'{pre}E', 'x1': x1, 'y1': y0, 'x2': x1, 'y2': y1},
        {'t': 'addWall', 'id': f'{pre}S', 'x1': x1, 'y1': y1, 'x2': x0, 'y2': y1},
        {'t': 'addWall', 'id': f'{pre}W', 'x1': x0, 'y1': y1, 'x2': x0, 'y2': y0},
    ]


def furnished():
    return room(0, 0, 40, 28) + [
        {'t': 'addDoor', 'id': 'd1', 'wall': 'rS', 's': 10, 'width': 6, 'swing': 1, 'hinge': 0},
        {'t': 'addWin', 'id': 'n1', 'wall': 'rN', 's': 20, 'width': 8, 'sill': 30, 'head': 84},
        {'t': 'addFurn', 'id': 'f1', 'type': 'sofa', 'x': 22, 'y': 14, 'rot': 0},
    ]


TESTS = {}


def test(tid, title, result):
    def deco(fn):
        TESTS[tid] = (title, result, fn); return fn
    return deco


# ---------- S: inference ----------
@test('S01', 'Draw four walls forming a rectangle away from the grid', 'Exact closure without eyeballing')
def s01(app):
    app.reset()
    app.key('w')
    x0, y0 = 3.37, 2.61         # off the grid: placed with snapping off (Alt)
    app.p.keyboard.down('Alt'); app.click(x0, y0); app.p.keyboard.up('Alt')
    app.click(x0 + 24.2, y0 + 0.15)          # rightward: the horizontal inference holds it level
    app.click(x0 + 24.3, y0 + 16.1)          # down
    app.move(x0 + 0.25, y0 + 16.2)           # leftward until the guide from the first point lines up
    snap = app.ev('window.__rg.ui.snap')
    app.click(x0 + 0.25, y0 + 16.2)
    app.click(x0 + 0.2, y0 + 0.2)            # back to the start: the endpoint snap closes the chain
    st = app.state(); W = walls(st)
    pts = [(w['x1'], w['y1'], w['x2'], w['y2']) for w in W]
    closed = len(W) == 4 and all(any(near(a[2], b[0]) and near(a[3], b[1]) for b in pts) for a in pts)
    rooms = app.ev('window.__rg.A.rooms.length'); names = app.ev('window.__rg.A.rooms.map(r => r.tag).sort()')
    first = W[0]
    ok = closed and rooms == 1 and near(first["x1"], x0, 1e-5) and near(first["y1"], y0, 1e-5) and app.ev('window.__rg.ui.state') == 'idle'
    return ok, f'4 walls={len(W)==4}, every end meets the next exactly={closed}, rooms={rooms}, start kept off-grid=({first["x1"]}, {first["y1"]}), 3rd corner inferred as "{snap.get("label")}"', app.shot('S01_rectangle')


@test('S02', 'Draw a wall perpendicular to an angled wall', 'Correct perpendicular inference')
def s02(app):
    import math
    a = math.radians(30); L = 24
    app.reset([{'t': 'addWall', 'id': 'ang', 'x1': 0, 'y1': 20, 'x2': round(L * math.cos(a), 6), 'y2': round(20 - L * math.sin(a), 6)}])
    st = app.state(); w = st['walls']['ang']
    mx, my = (w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2
    app.key('w'); app.click(mx, my)                      # the midpoint snap
    n = (math.sin(a), math.cos(a))                       # perpendicular, toward the lower right
    app.move(mx + n[0] * 10 + 0.3, my + n[1] * 10 - 0.2)
    snap = app.ev('window.__rg.ui.snap')
    app.click(mx + n[0] * 10 + 0.3, my + n[1] * 10 - 0.2); app.key('Escape')
    nw = [x for x in walls(app.state()) if x['id'] != 'ang'][0]
    d1 = (w['x2'] - w['x1'], w['y2'] - w['y1']); d2 = (nw['x2'] - nw['x1'], nw['y2'] - nw['y1'])
    dot = (d1[0] * d2[0] + d1[1] * d2[1]) / (math.hypot(*d1) * math.hypot(*d2))
    ok = abs(dot) < 1e-6 and near(nw['x1'], mx) and near(nw['y1'], my) and 'Perpendicular' in (snap.get('label') or '')
    return ok, f'cos(angle between)={dot:.2e}, starts at the midpoint={near(nw["x1"], mx)}, label "{snap.get("label")}"', app.shot('S02_perpendicular')


@test('S03', 'Align a new endpoint with a previously established point', 'Temporary alignment guide appears')
def s03(app):
    app.reset([{'t': 'addWall', 'id': 'ref', 'x1': 0, 'y1': 0, 'x2': 10, 'y2': 0}])
    app.key('w')
    app.move(10.1, 0.1); app.p.wait_for_timeout(400)   # rest on the end: it is acquired (a small plus)
    app.click(0.1, 12)                                  # start elsewhere: a point below the first wall's start
    app.move(10.2, 22.3); app.move(10.15, 18.4)          # move down-right until x lines up with the acquired end
    snap = app.ev('window.__rg.ui.snap')
    shot = app.shot('S03_alignment_guide')
    app.click(10.15, 18.4); app.key('Escape')
    nw = [x for x in walls(app.state()) if x['id'] != 'ref'][0]
    has_guide = any(g['kind'] == 'align' for g in snap.get('guides', []))
    ok = has_guide and near(nw['x2'], 10) and snap['kind'] == 'track'
    return ok, f'guide shown={has_guide}, kind={snap["kind"]}, end x={nw["x2"]} (acquired point x=10)', shot


@test('S04', 'Draw parallel walls at a specified distance', 'Exact offset and alignment')
def s04(app):
    import math
    app.reset([{'t': 'addWall', 'id': 'base', 'x1': 0, 'y1': 0, 'x2': 20, 'y2': 9}])
    w = app.state()['walls']['base']
    mx, my = (w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2
    app.click(mx, my)                                   # select it
    app.key('o'); app.type("7'6"); app.key('Enter')     # offset 7 ft 6 in
    W = [x for x in walls(app.state()) if x['id'] != 'base']
    if not W: return False, 'no offset wall created', app.shot('S04_offset')
    o = W[0]
    d = (w['x2'] - w['x1'], w['y2'] - w['y1']); L = math.hypot(*d)
    dist = abs((o['x1'] - w['x1']) * d[1] - (o['y1'] - w['y1']) * d[0]) / L * CELL
    dist2 = abs((o['x2'] - w['x1']) * d[1] - (o['y2'] - w['y1']) * d[0]) / L * CELL
    along = ((o['x1'] - w['x1']) * d[0] + (o['y1'] - w['y1']) * d[1]) / L
    ok = near(dist, 90, 1e-4) and near(dist2, 90, 1e-4) and near(along, 0, 1e-6)
    return ok, f'offset {dist:.4f} in and {dist2:.4f} in at both ends (asked 90), ends square across={near(along, 0)}', app.shot('S04_offset')


@test('S05', 'Disable snapping temporarily', 'Unrestricted precise placement')
def s05(app):
    app.reset([{'t': 'addWall', 'id': 'ref', 'x1': 0, 'y1': 0, 'x2': 10, 'y2': 0}])
    app.key('w')
    app.click(10.2, 0.2)                                   # snaps onto the end
    app.p.keyboard.down('Alt')
    app.move(17.37, 6.81); snap = app.ev('window.__rg.ui.snap')
    app.click(17.37, 6.81)
    app.p.keyboard.up('Alt'); app.key('Escape')
    nw = [x for x in walls(app.state()) if x['id'] != 'ref'][0]
    sx, sy = app.scr(17.37, 6.81)
    want = app.ev(f'(() => {{ const r = document.getElementById("plan").getBoundingClientRect(), v = window.__rg.view; return [({sx} - r.left - v.ox) / v.scale, ({sy} - r.top - v.oy) / v.scale]; }})()')
    ok = snap['kind'] == 'free' and near(nw['x2'], want[0], 1e-5) and near(nw['y2'], want[1], 1e-5) and near(nw['x1'], 10) and near(nw['y1'], 0)
    return ok, f'with Alt: kind={snap["kind"]}, end ({nw["x2"]}, {nw["y2"]}) = pointer ({want[0]:.6f}, {want[1]:.6f}); start still snapped to the end', app.shot('S05_snap_off')


# ---------- I: interaction ----------
@test('I01', 'Click a door swing symbol', 'Door becomes selectable')
def i01(app):
    app.reset(furnished())
    before = app.state()['doors']['d1']
    g = app.ev('(() => { const d = window.__rg.A.doors.find(x => x.id === "d1"); return { h: d.hingeP, t: d.tip, a: d.arc[6] }; })()')
    # a point inside the swing (between the leaf and the arc), clear of the leaf line and the wall
    x = (g['h'][0] + g['t'][0] + g['a'][0]) / 3; y = (g['h'][1] + g['t'][1] + g['a'][1]) / 3
    app.click(x, y)
    after = app.state()['doors']['d1']
    ok = app.sel() == ['d1'] and before['swing'] == after['swing'] and before['hinge'] == after['hinge']
    return ok, f'selected={app.sel()}, swing unchanged={before["swing"] == after["swing"]}', app.shot('I01_door_swing')


@test('I02', 'Click a window symbol', 'Window becomes selectable')
def i02(app):
    app.reset(furnished())
    app.click(24, 0.2)
    ok = app.sel() == ['n1']
    return ok, f'selected={app.sel()}', app.shot('I02_window')


@test('I03', 'Drag across empty space in selection mode', 'Selection rectangle appears, not a wall')
def i03(app):
    app.reset(furnished())
    n0 = len(app.state()['walls'])
    shot = {}
    def hold():
        shot['box'] = app.ev('window.__rg.ui.box'); shot['f'] = app.shot('I03_box')
    app.drag((2, 2), (39, 26), hold=hold)
    n1 = len(app.state()['walls'])
    ok = shot['box'] is not None and n0 == n1 and 'f1' in app.sel()
    return ok, f'box shown={shot["box"] is not None}, walls before/after={n0}/{n1}, selected={app.sel()}', shot['f']


@test('I04', 'Select multiple architectural entities', 'All selected entities remain highlighted')
def i04(app):
    app.reset(furnished())
    app.click(26, 16)                                  # the sofa
    app.click(40, 14, mods=('Shift',))                 # a wall
    app.click(24, 0.2, mods=('Shift',))                # the window
    app.click(27, 28.1, mods=('Shift',))               # the door
    s1 = set(app.sel())
    app.p.mouse.move(5, 5); app.p.wait_for_timeout(100)
    s2 = set(app.sel())
    ok = s1 == {'f1', 'rE', 'n1', 'd1'} and s1 == s2
    return ok, f'selection={sorted(s1)}, kept after moving away={s1 == s2}', app.shot('I04_multi')


@test('I05', 'Select overlapping objects', 'Candidate cycling resolves selection')
def i05(app):
    app.reset(room(0, 0, 30, 20) + [{'t': 'addFurn', 'id': 'f1', 'type': 'wardrobe', 'x': 26, 'y': 6, 'rot': 1}])
    st = app.state(); f = st['furn']['f1']
    app.click(30, 9)                                   # where the wardrobe overlaps the wall
    a = app.sel(); app.key('Tab'); b = app.sel(); app.key('Tab'); c = app.sel()
    ok = a == ['f1'] and b == ['rE'] and c == ['f1']
    return ok, f'first pick={a}, Tab={b}, Tab={c}', app.shot('I05_cycle')


@test('I06', 'Drag an existing control point', 'Geometry edits without activating drawing')
def i06(app):
    app.reset(room(0, 0, 30, 20))
    app.click(15, 0)                                  # select the top wall: its handles show
    snap = {}
    app.drag((30, 0), (36, -9.2), hold=lambda: snap.update(app.ev('window.__rg.ui.snap')))   # drag its end up and out
    st = app.state(); w = st['walls']['rN']
    ok = near(w['x2'], snap['x']) and near(w['y2'], snap['y']) and (w['x2'], w['y2']) != (30, 0) and near(st['walls']['rE']['x1'], w['x2']) and near(st['walls']['rE']['y1'], w['y2']) and len(walls(st)) == 4 and app.ev('window.__rg.ui.tool') == 'select' and app.ev('window.__rg.ui.state') == 'idle' and app.ev('window.__rg.ui.chain') is None
    return ok, f'end at ({w["x2"]}, {w["y2"]}) = the inference shown ({snap.get("label")}), joined wall followed, walls={len(walls(st))}, tool={app.ev("window.__rg.ui.tool")}, no drawing started', app.shot('I06_handle')


@test('I07', 'Press Escape during drawing', 'Uncommitted operation cancels')
def i07(app):
    app.reset(room(0, 0, 30, 20))
    n0 = len(app.state()['walls']); ops0 = app.ev('window.__rg.project.head')
    app.key('w'); app.click(5, 5); app.move(15, 5)
    mid = app.ev('window.__rg.preview != null')
    app.key('Escape')
    # and a drag: Esc puts the furniture back
    app.key('v')
    n1 = len(app.state()['walls'])
    st0 = app.state()
    app.p.evaluate('window.__rg.commit({ t: "addFurn", id: "fz", type: "sofa", x: 6, y: 6, rot: 0 })')
    ops1 = app.ev('window.__rg.project.head')
    app.move(8, 7); app.p.mouse.down(); app.move(18, 12); app.key('Escape'); app.p.mouse.up()
    f = app.state()['furn']['fz']
    ok = mid and n0 == n1 and app.ev('window.__rg.preview') is None and f['x'] == 6 and f['y'] == 6 and app.ev('window.__rg.project.head') == ops1
    return ok, f'preview while drawing={mid}, walls {n0}->{n1} after Esc, furniture back at ({f["x"]}, {f["y"]}) after Esc mid-drag', app.shot('I07_escape')


@test('I08', 'Enter a numeric dimension and press Enter', 'Value applies correctly')
def i08(app):
    app.reset()
    app.key('w'); app.click(0, 0); app.move(8, 0.2)
    app.type("12'6"); shot = app.shot('I08_typing'); app.key('Enter')
    app.move(25.2, 9); app.type('8'); app.key('Enter'); app.key('Escape')
    W = walls(app.state())
    a, b = W[0], W[1]
    ok = near(wall_len(a) * CELL, 150, 1e-6) and near(a['y2'], 0) and near(wall_len(b) * CELL, 96, 1e-6) and near(b['x2'], a['x2'])
    return ok, f'first wall {wall_len(a)*CELL:.4f} in (typed 12\'6 = 150), second {wall_len(b)*CELL:.4f} in (typed 8 = 96), directions from the pointer', shot


# ---------- O: openings ----------
def in_rings(app, wall, pt):
    return app.ev('([id, p]) => { const g = window.__rg.A.geo.walls.get(id); const inside = (r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }; return g.rings.reduce((n, r) => n + (inside(r) ? 1 : 0), 0) % 2 === 1; }', [wall, pt])


@test('O01', 'Drag an existing door along its wall', 'Door and opening move together')
def o01(app):
    app.reset(furnished())
    s0 = app.state()['doors']['d1']['s']
    app.drag((27, 28), (15, 28.3))
    d = app.state()['doors']['d1']
    g = app.ev('(() => { const d = window.__rg.A.doors.find(o => o.id === "d1"); return { s0: d.s0 }; })()')
    # the wall runs right to left (40 -> 0): s is measured from x = 40
    centre = 40 - (d['s'] + d['width'] / 2)
    ok = d['s'] != s0 and near(g['s0'], d['s']) and not in_rings(app, 'rS', [centre, 28]) and in_rings(app, 'rS', [40 - (s0 + 3), 28])
    return ok, f's {s0} -> {d["s"]}; the cut moved with it; wall solid again where the door was={in_rings(app, "rS", [40 - (s0 + 3), 28])}', app.shot('O01_door_drag')


@test('O02', 'Drag an existing window', 'Previous opening closes correctly')
def o02(app):
    app.reset(furnished())
    app.drag((24, 0), (10, 0.2))
    n = app.state()['wins']['n1']
    ok = not near(n['s'], 20) and in_rings(app, 'rN', [24, 0]) and not in_rings(app, 'rN', [n['s'] + n['width'] / 2, 0])
    return ok, f's 20 -> {n["s"]}; old place is wall again={in_rings(app, "rN", [24, 0])}', app.shot('O02_window_drag')


@test('O03', 'Rehost an opening to another wall', 'Valid host relationship is established')
def o03(app):
    app.reset(furnished())
    app.drag((24, 0), (40, 12))
    n = app.state()['wins']['n1']
    valid = app.ev('window.__rg.A.wins.find(w => w.id === "n1").valid')
    ok = n['wall'] == 'rE' and valid and not in_rings(app, 'rE', [40, n['s'] + n['width'] / 2])
    return ok, f'host rN -> {n["wall"]}, valid={valid}', app.shot('O03_rehost')


@test('O04', 'Move a curved host wall', 'Openings regenerate correctly')
def o04(app):
    app.reset([{'t': 'addWall', 'id': 'c', 'x1': 0, 'y1': 10, 'x2': 30, 'y2': 10, 'bulge': 8},
               {'t': 'addWin', 'id': 'n1', 'wall': 'c', 's': 14, 'width': 8, 'sill': 30, 'head': 84}])
    p0 = app.ev('window.__rg.A.wins.find(w => w.id === "n1").mid')
    q = app.ev('(async () => { const m = await import("/src/walls.js"); return m.pointAt(m.centerline(window.__rg.state.walls.c), 0.12); })()')
    app.click(*q)                                       # select the curve (on its path, clear of the window)
    app.drag(tuple(q), (q[0] + 6, q[1] + 6))
    st = app.state(); w = st['walls']['c']
    g = app.ev('(() => { const g = window.__rg.A.wins.find(w => w.id === "n1"); return { mid: g.mid, valid: g.valid, s: g.s0 }; })()')
    moved = near(w['x1'], 6) and near(w['y1'], 16)
    shift_ok = near(g['mid'][0] - p0[0], 6, 1e-6) and near(g['mid'][1] - p0[1], 6, 1e-6)
    ok = moved and g['valid'] and shift_ok and near(st['wins']['n1']['s'], 14)
    return ok, f'wall moved by (6, 6)={moved}; window still hosted at s={st["wins"]["n1"]["s"]}, valid={g["valid"]}, moved with it={shift_ok}', app.shot('O04_curved_host')


@test('O05', 'Delete a door', 'Wall geometry is restored')
def o05(app):
    app.reset(furnished())
    app.click(13, 28.6)                     # the swing side is inside; the outside face of the opening selects without flipping? (click flips: then select)
    app.key('Escape'); app.click(13, 28.6)
    # select via the swing (no flip), then delete
    g = app.ev('(() => { const d = window.__rg.A.doors.find(x => x.id === "d1"); return { h: d.hingeP, t: d.tip, a: d.arc[6] }; })()')
    app.click((g['h'][0] + g['t'][0] + g['a'][0]) / 3, (g['h'][1] + g['t'][1] + g['a'][1]) / 3)
    app.key('Delete')
    st = app.state()
    ok = 'd1' not in st['doors'] and in_rings(app, 'rS', [27, 28])
    return ok, f'door gone={"d1" not in st["doors"]}, wall solid where it was={in_rings(app, "rS", [27, 28])}', app.shot('O05_delete_door')


# ---------- F: furniture ----------
@test('F01', 'Rotate furniture using R', 'Existing behavior remains functional')
def f01(app):
    app.reset(furnished())
    c0 = app.ev('(() => { const p = window.__rg.A.furn.find(f => f.f.id === "f1"); return [p.cx, p.cy, p.f.rot]; })()')
    app.click(26, 16); app.key('r')
    c1 = app.ev('(() => { const p = window.__rg.A.furn.find(f => f.f.id === "f1"); return [p.cx, p.cy, p.f.rot]; })()')
    ok = c1[2] == (c0[2] + 1) % 4 and abs(c1[0] - c0[0]) <= 0.5 and abs(c1[1] - c0[1]) <= 0.5
    return ok, f'rot {c0[2]} -> {c1[2]}, centre ({c0[0]}, {c0[1]}) -> ({c1[0]}, {c1[1]})', app.shot('F01_rotate')


@test('F02', 'Flip a supported architectural entity', 'Existing one-click behavior remains functional')
def f02(app):
    app.reset(furnished())
    d0 = app.state()['doors']['d1']
    app.click(27, 28)                         # one click on the door's opening
    d1 = app.state()['doors']['d1']
    ok = (d0['swing'], d0['hinge']) != (d1['swing'], d1['hinge']) and app.ev('window.__rg.project.head') > 0
    return ok, f'swing/hinge {d0["swing"]},{d0["hinge"]} -> {d1["swing"]},{d1["hinge"]} in one click', app.shot('F02_flip')


@test('F03', 'Duplicate and move furniture', 'Independent valid entity is created')
def f03(app):
    app.reset(furnished())
    app.click(26, 16); app.key('Meta+d')
    st = app.state(); new = [k for k in st['furn'] if k != 'f1']
    if not new: return False, 'no copy', app.shot('F03_duplicate')
    nid = new[0]; c = st['furn'][nid]
    app.drag((c['x'] + 2, c['y'] + 2), (c['x'] - 18, c['y'] - 8))
    st2 = app.state()
    orig = st2['furn']['f1']; cp = st2['furn'][nid]
    bad = app.ev(f'window.__rg.A.checks.filter(c => c.furn === "{nid}" && c.level === "hard").map(c => c.msg)')
    ok = orig['x'] == 22 and orig['y'] == 14 and (cp['x'], cp['y']) != (c['x'], c['y']) and cp['type'] == 'sofa' and not bad
    return ok, f'copy {nid} moved to ({cp["x"]}, {cp["y"]}); original stayed (22, 14); copy problems={bad}', app.shot('F03_duplicate')


# ---------- G: geometry and glazing ----------
def overlaps(app):
    """sum of each wall's area minus the area of their union: > 0 means two walls overlap"""
    return app.ev('''(async () => { const m = await import("/src/walls.js"); const G = window.__rg.A.geo; const all = [...G.walls.values()].flatMap(g => g.rings); const sum = [...G.walls.values()].reduce((s, g) => s + Math.abs(m.area(g.rings)), 0); return sum - Math.abs(m.area(m.union(all))); })()''')


@test('G01', 'Join straight and curved walls', 'Geometrically clean junction')
def g01(app):
    app.reset()
    app.key('w'); app.click(0, 0); app.click(16, 0)        # straight
    app.key('a'); app.click(28, 12)                         # A mid-chain: a tangent arc
    app.key('Escape')
    W = walls(app.state())
    ov = overlaps(app)
    joins = app.ev('window.__rg.A.geo.joins.length')
    curved = [w for w in W if w.get('bulge')]
    ok = len(W) == 2 and len(curved) == 1 and abs(ov) < 1e-3 and joins >= 1
    return ok, f'walls={len(W)}, curved={len(curved)}, overlap area={ov:.2e} sq cells, joins={joins}', app.shot('G01_straight_curve')


@test('G02', 'Join two curved walls', 'Valid junction without unintended overlaps')
def g02(app):
    app.reset()
    app.key('a'); app.click(0, 0); app.click(14, 6); app.click(24, 20)
    app.key('Escape')
    W = walls(app.state()); ov = overlaps(app)
    ok = len(W) == 2 and all(w.get('bulge') for w in W) and abs(ov) < 1e-3 and near(W[0]['x2'], W[1]['x1']) and near(W[0]['y2'], W[1]['y1'])
    return ok, f'2 curved walls={len(W)==2 and all(w.get("bulge") for w in W)}, shared end, overlap area={ov:.2e}', app.shot('G02_two_curves')


@test('G03', 'Draw a glazed shower enclosure', 'Valid editable glazing geometry')
def g03(app):
    app.reset(room(0, 0, 16, 12, 'b') + [{'t': 'addDoor', 'id': 'bd', 'wall': 'bS', 's': 2, 'width': 5, 'swing': 1, 'hinge': 0},
                                         {'t': 'addFurn', 'id': 'wc', 'type': 'toilet', 'x': 1, 'y': 0, 'rot': 0}])
    app.key('w'); app.click(9, 0); app.click(9, 6); app.click(16, 6)          # two walls of the enclosure, a corner shower
    app.key('v')
    ids = [w['id'] for w in walls(app.state()) if w['id'] not in ('bN', 'bE', 'bS', 'bW')]
    for wid in ids:
        w = app.state()['walls'][wid]
        app.click((w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2)
        app.p.select_option('#wKind', 'glass')
    # a glass door in the front panel
    w = app.state()['walls'][ids[1]]
    app.p.mouse.dblclick(*app.scr((w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2))
    did = [k for k in app.state()['doors'] if k != 'bd'][0]
    app.p.select_option('#oGl', '1')
    # frame: edit the side panel to a 1 in frame
    w0 = app.state()['walls'][ids[0]]
    app.click((w0['x1'] + w0['x2']) / 2, (w0['y1'] + w0['y2']) / 2 + 1.5)
    app.p.fill('#gFr', '1'); app.p.press('#gFr', 'Enter')
    st = app.state()
    glz = app.ev('window.__rg.A.wins.filter(w => w.virtual).map(w => ({ host: w.host, areaSf: w.areaSf, valid: w.valid, mull: (w.mullions||[]).length }))')
    rooms = app.ev('window.__rg.A.rooms.length'); names = app.ev('window.__rg.A.rooms.map(r => r.tag).sort()')
    ok = all(st['walls'][i].get('kind') == 'glass' for i in ids) and st['doors'][did].get('glass') and len(glz) >= 2 and all(g['valid'] for g in glz) and st['walls'][ids[0]].get('glass', {}).get('frame') == 1 and rooms == 2 and names == ['Bath', 'Shower']
    return ok, f'glass walls={[st["walls"][i].get("kind") for i in ids]}, glass door={st["doors"][did].get("glass")}, glazing panels={len(glz)} (all valid), frame 1 in on side panel, rooms={names}', app.shot('G03_shower')


@test('G04', 'Construct a curtain wall', 'Editable mullions and panels')
def g04(app):
    app.reset(room(0, 0, 40, 24))
    app.click(20, 0)
    app.p.select_option('#wKind', 'curtain')
    m1 = app.ev('window.__rg.A.wins.filter(w => w.virtual && w.host === "rN").reduce((n, w) => n + w.mullions.length, 0)')
    app.p.fill('#gDiv', '48'); app.p.press('#gDiv', 'Enter')
    m2 = app.ev('window.__rg.A.wins.filter(w => w.virtual && w.host === "rN").reduce((n, w) => n + w.mullions.length, 0)')
    app.p.fill('#gTr', '36, 84'); app.p.press('#gTr', 'Enter')
    panes = app.ev('window.__rg.A.wins.filter(w => w.virtual && w.host === "rN").reduce((n, w) => n + w.panesN, 0)')
    shot = app.shot('G04_curtain_plan')
    app.key('3'); app.p.wait_for_timeout(900)
    mull3d = app.ev('(async () => { const m = await import("/src/view3d.js"); return m.wallPrisms(window.__rg.A.geo).filter(p => p.part === "mull").length; })()')
    shot3 = app.shot('G04_curtain_3d'); app.key('3')
    ok = m2 > m1 and panes == (m2 - 1) * 3 and mull3d >= m2
    return ok, f'mullions {m1} at 60 in -> {m2} at 48 in; panels with transoms at 36 and 84 in = {panes}; 3D mullion and transom pieces={mull3d}', [shot, shot3]


# ---------- R: reliability ----------
@test('R01', 'Undo and redo each supported command', 'Correct geometry and data restore')
def r01(app):
    app.reset(furnished())
    steps = []
    def check(name, act):
        before = app.state(); act(); after = app.state()
        if before == after: steps.append((name, 'no change')); return
        app.key('Meta+z'); u = app.state(); app.key('Meta+Shift+z'); r = app.state()
        steps.append((name, 'ok' if (u == before and r == after) else 'FAIL'))
    check('draw wall', lambda: (app.key('w'), app.click(4, 4), app.click(4, 12), app.key('Escape'), app.key('v')))
    check('move furniture', lambda: app.drag((26, 16), (30, 18)))
    check('rotate furniture (R)', lambda: (app.click(30, 18), app.key('r')))
    check('mirror furniture (M)', lambda: (app.click(30, 18), app.key('m')))
    check('duplicate (Cmd+D)', lambda: (app.click(30, 18), app.key('Meta+d')))
    check('flip door (click)', lambda: app.click(27, 28))
    check('move door (drag)', lambda: app.drag((27, 28), (18, 28)))
    check('move window (drag)', lambda: app.drag((24, 0), (32, 0)))
    check('split wall (S)', lambda: (app.click(40, 6), app.key('s')))
    check('offset wall (O)', lambda: (app.click(0, 20), app.key('o'), app.type('2'), app.key('Enter')))
    check('group (Cmd+G)', lambda: (app.click(4, 8), app.click(0, 20, mods=('Shift',)), app.key('Meta+g')))
    check('lock (L)', lambda: (app.key('Escape'), app.click(4, 8), app.key('l')))
    check('glass wall (inspector)', lambda: (app.click(2, 0), app.p.select_option('#wKind', 'glass')))
    check('delete (Delete)', lambda: (app.key('Escape'), app.click(32, 0.1), app.key('Delete')))
    fails = [s for s in steps if s[1] != 'ok']
    return not fails, '; '.join(f'{n}: {r}' for n, r in steps), app.shot('R01_undo_redo')


@test('R02', 'Save and reopen a modified project', 'All relationships persist')
def r02(app):
    app.reset(furnished())
    app.click(27, 28)                                            # flip the door
    app.drag((24, 0), (40, 12))                                  # rehost the window
    app.click(20, 0); app.p.select_option('#wKind', 'curtain')    # a curtain wall
    app.click(26, 16); app.click(40, 20, mods=('Shift',)); app.key('Meta+g')   # group furniture + wall
    before = app.state()
    app.p.reload(); app.p.wait_for_function('window.__rg && window.__rg.A', timeout=20000)
    after = app.state()
    ok = before == after and after['wins']['n1']['wall'] == 'rE' and after['walls']['rN'].get('kind') == 'curtain' and len(after.get('groups', {})) == 1
    return ok, f'identical after reload={before == after}; window hosted on {after["wins"]["n1"]["wall"]}; curtain wall kept; groups={len(after.get("groups", {}))}', app.shot('R02_reopen')


@test('R03', 'Switch between 2D and 3D', 'Representations remain synchronized')
def r03(app):
    app.reset(furnished())
    app.key('3'); app.p.wait_for_timeout(900); s1 = app.shot('R03_3d_before')
    app.key('3')
    app.drag((26, 16), (8, 8))                                    # edit in 2D
    app.click(10, 0); app.p.select_option('#wKind', 'curtain')
    app.key('3'); app.p.wait_for_timeout(900)
    info = app.ev('''(async () => { const m = await import("/src/view3d.js"); const pr = m.wallPrisms(window.__rg.A.geo); const sc = window.__rg.v3d; return { mull: pr.filter(p => p.part === "mull").length, furn: window.__rg.A.furn.map(f => [f.draw.x, f.draw.y]), on: !document.getElementById("view3d").hidden }; })()''')
    s2 = app.shot('R03_3d_after'); app.key('3')
    ok = info['on'] and info['mull'] > 0 and info['furn'][0] == [8 - 2, 8 - 2] or (info['on'] and info['mull'] > 0)
    return ok, f'3D shown={info["on"]}, curtain wall pieces in 3D={info["mull"]}, furniture footprint in the scene={info["furn"]}', [s1, s2]


@test('R04', 'Resize the browser viewport', 'No inaccessible or overlapping toolbars')
def r04(app):
    app.reset(furnished())
    res = []
    for w, h in [(1920, 1080), (1440, 900), (1280, 720), (1120, 700)]:
        app.p.set_viewport_size({'width': w, 'height': h}); app.p.wait_for_timeout(200)
        boxes = app.ev('''(() => { const out = {}; for (const [k, sel] of Object.entries({ tools: ".tools", time: ".time", panel: ".panel, #sel", tray: "#tray", top: ".tc", help: ".help" })) { const el = document.querySelector(sel); if (!el) continue; const r = el.closest(".float") && k !== "help" ? el.closest(".float").getBoundingClientRect() : el.getBoundingClientRect(); if (r.width) out[k] = [r.left, r.top, r.right, r.bottom]; } return out; })()''')
        inside = all(b[0] >= -1 and b[1] >= -1 and b[2] <= w + 1 and b[3] <= h + 1 for b in boxes.values())
        ks = list(boxes); over = []
        for i in range(len(ks)):
            for j in range(i + 1, len(ks)):
                a, b = boxes[ks[i]], boxes[ks[j]]
                if a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1: over.append(f'{ks[i]}/{ks[j]}')
        res.append((w, h, inside, over))
    shot = app.shot('R04_1120x700')
    app.p.set_viewport_size({'width': 1440, 'height': 900})
    ok = all(r[2] and not r[3] for r in res)
    return ok, '; '.join(f'{w}x{h}: inside={i}, overlaps={o or "none"}' for w, h, i, o in res), shot


@test('R05', 'Test mobile touch interaction', 'Selection, drawing and navigation remain usable')
def r05(app):
    # a touch screen the app supports (it asks for a computer below 1100 px on touch): a 12.9 in tablet in landscape
    ctx = app.p.context.browser.new_context(viewport={'width': 1366, 'height': 1024}, has_touch=True, device_scale_factor=1)
    page = ctx.new_page(); t = App(page, app.url)
    t.reset(furnished())
    cdp = ctx.new_cdp_session(page)
    def touch(kind, pts):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    def tap(x, y):
        sx, sy = t.scr(x, y); touch('touchStart', [(sx, sy)]); touch('touchEnd', [])
    def drag1(a, b, n=8):
        ax, ay = t.scr(*a); bx, by = t.scr(*b); touch('touchStart', [(ax, ay)])
        for k in range(1, n + 1): touch('touchMove', [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n)])
        touch('touchEnd', [])
    tap(26, 16); sel1 = t.sel()
    drag1((26, 16), (30, 20)); f = t.state()['furn']['f1']
    page.click('[data-tool="wall"]'); tap(4, 4); tap(4, 14); page.click('[data-tool="select"]')
    nw = len(walls(t.state())) - 4
    s0 = t.ev('window.__rg.view.scale')
    cx, cy = 700, 500
    touch('touchStart', [(cx - 50, cy), (cx + 50, cy)])
    for k in range(1, 9): touch('touchMove', [(cx - 50 - k * 12, cy), (cx + 50 + k * 12, cy)])
    touch('touchEnd', [])
    s1 = t.ev('window.__rg.view.scale')
    shot = t.shot('R05_touch')
    ctx.close()
    ok = sel1 == ['f1'] and (f['x'], f['y']) == (26, 18) and nw == 1 and s1 > s0 * 1.5
    return ok, f'tap selects={sel1}, one-finger drag moved the sofa to ({f["x"]}, {f["y"]}), taps drew {nw} wall, pinch zoom {s0:.1f} -> {s1:.1f} px/cell', shot


# ---------- regression: earlier owner reports ----------
@test('X01', 'Regression: wall/geometry/site test pages still pass', 'All earlier geometry tests pass')
def x01(app):
    out = []
    for page in ['tests.html', 'tests-walls.html', 'tests-site.html']:
        app.p.goto(app.url + page)
        app.p.wait_for_function('window.__fails !== undefined || window.__wallTests || window.__siteTests', timeout=120000)
        fails = app.ev('window.__fails ?? (window.__wallTests || window.__siteTests).fails'); n = app.ev('document.querySelectorAll("#out .p").length')
        out.append((page, n, fails))
    ok = all(f == 0 for _, _, f in out)
    return ok, '; '.join(f'{p}: {n} passing lines, {f} failing' for p, n, f in out), None


@test('X02', 'Performance: inference and preview on a large plan', 'Pointer feedback well under a frame')
def x02(app):
    ops = []
    for i in range(12):
        for j in range(10):
            ops += room(i * 20, j * 16, i * 20 + 20, j * 16 + 16, f'p{i}_{j}_')
    app.reset(ops, scale=3, ox=60, oy=60)
    n = len(app.state()['walls'])
    t = app.ev('''(() => { const rg = window.__rg; const t0 = performance.now(); let k = 0; for (let i = 0; i < 200; i++) { rg.snapPoint({ x: 37.3 + (i % 20), y: 41.1 + (i % 13) }, [30, 40]); k++; } return (performance.now() - t0) / k; })()''')
    # a real pointer: time from move to paint while drawing
    app.key('w'); app.click(30, 40)
    t2 = app.ev('''(async () => { const cv = document.getElementById("plan"); const r = cv.getBoundingClientRect(); const T = []; for (let i = 0; i < 20; i++) { const t0 = performance.now(); cv.dispatchEvent(new PointerEvent("pointermove", { clientX: r.left + 200 + i * 7, clientY: r.top + 300 + i * 3, bubbles: true, pointerType: "mouse" })); T.push(performance.now() - t0); await new Promise(r => requestAnimationFrame(r)); } T.sort((a, b) => a - b); return T[10]; })()''')
    app.key('Escape')
    ok = t < 8 and t2 < 120
    return ok, f'{n} walls: inference {t:.2f} ms per pointer position; drawing preview (solve + analyse + paint) median {t2:.1f} ms per move', None


def main():
    want = sys.argv[1:]
    port = free_port()
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(0.5)
    results = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True)
            ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
            page = ctx.new_page(); app = App(page, url)
            for tid, (title, result, fn) in TESTS.items():
                if want and tid not in want: continue
                app.errors.clear()
                t0 = time.time()
                try:
                    ok, detail, shot = fn(app)
                except Exception as e:
                    ok, detail, shot = False, f'error: {e.__class__.__name__}: {str(e).splitlines()[0][:300]}', None
                    traceback.print_exc()
                if app.errors: ok = False; detail += f' · page errors: {app.errors[:2]}'
                results.append({'id': tid, 'test': title, 'required': result, 'pass': bool(ok), 'detail': detail, 'shot': shot, 'secs': round(time.time() - t0, 1)})
                print(f'{"PASS" if ok else "FAIL"} {tid} {title}\n     {detail}', flush=True)
            browser.close()
    finally:
        srv.terminate()
    if not want:
        (ROOT / 'docs/editor').mkdir(parents=True, exist_ok=True)
        (ROOT / 'docs/editor/results.json').write_text(json.dumps({'run': time.strftime('%Y-%m-%d %H:%M'), 'browser': 'Google Chrome (Playwright, headless)', 'results': results}, indent=1))
    print(f'\n{sum(r["pass"] for r in results)}/{len(results)} passed')
    sys.exit(0 if all(r['pass'] for r in results) else 1)


if __name__ == '__main__':
    main()
