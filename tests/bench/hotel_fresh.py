"""The hotel designed again from a blank drawing, with Stroom's own tools: mouse and keyboard only (user.py's lint refuses anything else).
No position is read from any earlier model. Everything stands on one square setting-out: 13'-6" bays, 135 ft each way, so every wall is at 0 or 90 degrees.
The owner's decisions: 15 ft storeys, two-storey arches, the Level 2 floor at their middle, doors in arches 5 and 6 up to that floor.
The sizes and rooms below are a first proposal for the owner, not his decisions.   OUT=folder python tests/bench/hotel_fresh.py"""
import json, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; OUT = Path(os.environ['OUT']); PORT = int(os.environ.get('PORT', 8841)); B = 27      # one bay, in 6 in cells
AT = (32, 74)      # where the plan's north-west corner goes on the site, so that its south-west corner stands at High and Poplar
srv = subprocess.Popen([sys.executable, 'tools/serve.py', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); pg = b.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2); u = User(pg, OUT); pg.goto(f'http://127.0.0.1:{PORT}/?old'); pg.wait_for_function('window.__rg && window.__rg.A')
        def field(q, v): pg.fill(q, v); pg.press(q, 'Enter'); u.n['keys'] += len(v) + 1; pg.wait_for_timeout(120)
        def near(p, sc):
            for _ in range(60):
                s = u.scale(); r = math.log(sc / s)
                if abs(r) < .06: break
                pg.mouse.move(700, 440); pg.mouse.wheel(0, math.copysign(max(40, min(400, abs(r) / .0015)), -r)); u.n['wheel'] += 1
                if u.scale() == s: break
            for _ in range(40):
                x, y = u.scr(*p)
                if 380 < x < 1040 and 190 < y < 720: return
                pg.mouse.move(700, 440); pg.mouse.wheel((x - 700) or 1, y - 440); u.n['wheel'] += 1
        on = lambda p: (p[0] + AT[0], p[1] + AT[1])
        tap = lambda p, sc=14: (near(on(p), sc), u.click(*on(p)))
        free = lambda: (u.key('Escape'), u.key('Escape'), u.key('v'))
        def wall(x0, y0, x1, y1, t):
            if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
            if u.read('document.getElementById("dkT").value') != f'{t:g}': field('#dkT', f'{t:g}')
            tap((x0, y0)); ang = {(1, 0): 0, (0, -1): 90, (-1, 0): 180, (0, 1): 270}[((x1 > x0) - (x1 < x0), (y1 > y0) - (y1 < y0))]
            u.type(f"{(abs(x1 - x0) + abs(y1 - y0)) / 2:g}'<{ang}"); u.key('Enter'); u.key('Escape')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')
            time.sleep(.45)
        def pick(x, y, want='walls'):
            u.key('v'); u.key('Escape'); tap((x, y)); return u.read('window.__rg.ui.sel')
        def door(x, y, w=36):
            free(); near(on((x, y)), 14); n = set(u.state()['doors']); u.dbl(*on((x, y))); pg.wait_for_timeout(200); new = [d for d in u.state()['doors'] if d not in n]
            if not new: return f'no door at {x},{y}: {u.toast()}'
            if pg.locator('#dW').count(): field('#dW', str(w))
            return u.read('(i) => [i, window.__rg.state.doors[i].width * 6]', new[0])
        count = lambda: u.read('({walls: Object.keys(window.__rg.state.walls).length, doors: Object.keys(window.__rg.state.doors).length, rooms: window.__rg.A.rooms.map(r => r.name + " " + Math.round(r.area)), red: window.__rg.A.checks.filter(c => c.kind === "geometry").map(c => c.msg)})')
        OUTER = [(0, 10 * B, 10 * B, 10 * B, 12), (10 * B, 10 * B, 10 * B, 0, 12), (10 * B, 0, 0, 0, 12), (0, 0, 0, 10 * B, 12)]
        # the core, the same on every level: three guest lifts to the south, a service lift to the north, two stairs that turn back, a riser between them, toilets beside it
        CORE = [(108, 108, 162, 108, 8), (162, 108, 162, 162, 8), (162, 162, 108, 162, 8), (108, 162, 108, 108, 8), (108, 150, 162, 150, 8), (126, 108, 126, 162, 8), (144, 108, 144, 162, 8), (126, 128, 144, 128, 8), (81, 135, 108, 135, 5), (94.5, 108, 94.5, 135, 5)]
        COLS = [(x * B - 2, y * B, x * B + 2, y * B, 24) for y in (2, 4, 6, 8) for x in (2, 4, 6, 8) if (x, y) not in ((4, 4), (6, 4), (4, 6), (6, 6))]
        L1 = [(81, 108, 81, 270, 5), (189, 108, 189, 270, 5), (0, 108, 108, 108, 5), (162, 108, 270, 108, 5), (150, 0, 150, 108, 5)]
        L2 = [(81, 108, 81, 189, 5), (189, 108, 189, 189, 5), (81, 189, 189, 189, 5), (0, 108, 108, 108, 5), (162, 108, 270, 108, 5), (135, 189, 135, 270, 5), (108, 81, 162, 81, 5), (108, 81, 108, 108, 5), (162, 81, 162, 108, 5)]
        def many(ws):
            for w in ws: wall(*w)
            free(); return count()
        u.step('blank', lambda: count()); u.shot('0-blank')
        def site():
            u.css('#startQ'); u.type('110 E High St, Oxford, OH'); u.css('#startGo'); pg.wait_for_function('window.__rg.ui.siteGeo || (!document.getElementById("startGo").disabled && document.getElementById("startMsg").innerText)', timeout=90000); pg.wait_for_timeout(1500)
            return u.read('({msg: document.getElementById("startMsg").innerText, buildings: window.__rg.ui.siteGeo?.buildings?.length, card: !document.getElementById("start").hidden})')
        s = u.step('site', site)
        if not isinstance(s, dict) or s['card']: raise SystemExit('no site, so nothing can be drawn')
        u.step('outer walls', lambda: many(OUTER))
        def storey():
            free(); field('#lvH', "15'"); field('#lvS', '12"'); return u.read('window.__rg.stack.levels.map(l => [l.elev, l.height, l.slab])')
        u.step('storey height', storey)
        u.step('core', lambda: many(CORE)); u.step('columns', lambda: many(COLS)); u.step('rooms', lambda: many(L1)); u.css('#bFit'); u.shot('1-walls')
        u.step('doors', lambda: [door(81, 216, 72), door(189, 216, 72), door(27, 108), door(243, 108), door(175, 108), door(150, 40), door(108, 145), door(162, 145), door(88, 135), door(101, 135), door(68, 0, 72), door(202, 0, 72)]); free(); u.css('#bFit'); pg.wait_for_timeout(300); u.shot('2-doors'); print(count())
        off = lambda: (free(), near(on((135, 290)), 10), u.click(*on((135, 290))), u.key('Escape'))      # a click on empty ground leaves the last field
        def stair(x, y):
            off(); u.key('t'); near(on((x, y - 10)), 14); pg.keyboard.down('Alt'); u.click(*on((x, y))); u.click(*on((x, y - 12))); pg.keyboard.up('Alt'); pg.wait_for_timeout(300); u.css('[data-shape="U"]'); pg.wait_for_timeout(150); field('#stW', '44'); out = u.read('(() => { const i = window.__rg.ui.sel, p = window.__rg.A.stairs.find(s => s.id === i), w = p.walk || p.poly || []; return [window.__rg.state.stairs[i], Object.keys(p), document.querySelector("#panel, .panel")?.innerText.slice(0, 400)]; })()'); return out
        def lift(x, y, inward=-1, car=None):
            off(); u.key('u'); near(on((x, y + inward * 6)), 14); u.click(*on((x, y))); u.click(*on((x, y + inward * 6))); pg.wait_for_timeout(300)
            for q, v in zip(('#lfW', '#lfD', '#lfO'), car or ()): field(q, v)
            return u.read('(() => { const s = window.__rg.state.stairs[window.__rg.ui.sel]; return [s.width, s.depth, s.door]; })()')
        level = lambda i: (free(), u.css(f'[data-level="{u.read("window.__rg.project.levelOrder")[i]}"]'), pg.wait_for_timeout(500))
        u.step('level 2', lambda: (u.css('#lvAdd'), pg.wait_for_timeout(400), storey(), count())[2:])
        u.step('level 2 core, columns and rooms', lambda: many(CORE + COLS + L2))
        u.step('level 2 doors', lambda: [door(81, 150, 72), door(189, 150, 72), door(175, 108, 72), door(108, 145), door(162, 145), door(88, 135), door(101, 135), door(135, 250, 72), door(108, 95), door(162, 95)])
        level(0)
        u.step('stairs', lambda: [stair(112.6, 141), stair(148.6, 141)]); u.step('lifts', lambda: [lift(117, 162), lift(135, 162), lift(153, 162), lift(135, 108, 1, ('72', '96', '48'))]); u.css('#bFit'); pg.wait_for_timeout(300); u.shot('3-stairs')
        def name(x, y, n, use=None):
            free(); near(on((x, y)), 18 if use else 6); u.click(*on((x, y))); pg.wait_for_timeout(150)
            if use: pg.select_option('#rmU', label=use); pg.wait_for_timeout(120)
            field('#rmN', n); return n
        COREN = [(117, 151.3, 'Lift 1', 'Shaft'), (135, 151.3, 'Lift 2', 'Shaft'), (153, 151.3, 'Lift 3', 'Shaft'), (135, 126.4, 'Service lift', 'Shaft'), (135, 139, 'Pipes and ducts', 'Shaft'), (122.5, 146, 'Stair A'), (158, 146, 'Stair B'), (85, 120, 'Toilets 1'), (101, 120, 'Toilets 2')]
        L1N = [(110, 235, 'Lobby'), (40, 200, 'Bar'), (230, 200, 'Shop'), (40, 80, 'Kitchen and stores'), (230, 80, 'Deliveries and staff')] + COREN
        L2N = [(95, 175, 'Landing'), (40, 235, 'Restaurant'), (230, 235, 'Shops'), (60, 80, 'Events room'), (135, 90, 'Pantry')] + COREN
        u.step('names', lambda: [name(*q) for q in L1N]); level(1); u.step('names above', lambda: [name(*q) for q in L2N]); level(0)
        box = lambda: pg.locator('#evC').bounding_box()
        def arches(x, y):
            """one arch drawn on the wall, its sizes typed, then the picture with ten in it clicked"""
            free(); near(on((x, y)), 10); u.click(*on((x, y))); u.css('#wElev'); pg.wait_for_timeout(500); e = box(); g = e['y'] + e['height'] - 52
            pg.mouse.move(e['x'] + 400, g); pg.mouse.down(); pg.mouse.move(e['x'] + 430, g - 60, steps=4); pg.mouse.move(e['x'] + 450, g - 100, steps=4); pg.mouse.up(); u.n['drags'] += 1; pg.wait_for_timeout(300)
            field('[data-f=width]', "10'4"); field('[data-f=head]', "29'"); u.css('#evSemi'); pg.wait_for_timeout(200); u.css('[data-n="10"]'); pg.wait_for_timeout(400)
            return u.read('Object.values(window.__rg.state.rows).map(r => [r.wall, r.n, r.width * 6, r.head, r.a, r.b])')
        def entrance(n):
            e = box(); W = sorted((o for o in u.state()['wins'].values() if o['head'] > 300 and o['wall'] == u.read('window.__rg.state.wins[window.__rg.ui.sel]?.wall')), key=lambda o: o['s']); g = e['y'] + e['height'] - 62; want = W[n - 1]['id']
            for x in range(int(e['x']) + 60, int(e['x'] + e['width']) - 60, 9):
                if u.read('window.__rg.ui.sel') == want: break
                pg.mouse.click(x, g); u.n['clicks'] += 1
            u.css('#evDoor'); pg.wait_for_timeout(200); field('[data-f=dw]', "8'"); field('[data-f=dh]', "14'"); return u.read('(i) => window.__rg.state.wins[i].door', want)
        u.step('arches on High Street', lambda: arches(60, 270)); u.step('entrances', lambda: [entrance(5), entrance(6)]); u.shot('4-high-street'); pg.locator('#evC').screenshot(path=str(OUT / '4-elevation.png')); u.css('#evX')
        u.step('arches on Poplar Street', lambda: arches(0, 60)); u.css('#evX'); free()
        for i in (0, 1):
            level(i); u.css('#bFit'); pg.wait_for_timeout(400); u.shot(f'5-level-{i + 1}')
            W = u.state()['walls'].values(); off = [w['id'] for w in W if w['x1'] != w['x2'] and w['y1'] != w['y2']]; bent = [w['id'] for w in W if w.get('bulge') or w.get('via')]
            print(f'level {i + 1}:', len(W), 'walls; not at 0 or 90 degrees:', off, 'curved:', bent, '|', count())
        level(0); print('slab, inches:', u.read('window.__rg.stack.levels.map(l => [l.elev, l.slab])')); print(u.errors, u.n)
        with pg.expect_download() as d: pg.click('#bExport')
        d.value.save_as(OUT / 'hotel-fresh.json')
        pg.set_input_files('#file', str(OUT / 'hotel-fresh.json')); pg.wait_for_timeout(3500); s2 = u.state(); print('reopened:', len(s2['walls']), 'walls', len(s2['wins']), 'arches', len(s2['doors']), 'doors')
        pg.click('#b3d'); pg.wait_for_timeout(1500); pg.click('#bWhole'); pg.wait_for_timeout(2500); u.shot('6-3d'); b.close()
finally: srv.terminate()
