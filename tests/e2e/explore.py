"""Newcomer walkthroughs (2026-12-17): build the brief's seven projects with real input only, and screenshot each.
Test data, not real buildings. Run: ~/.venvs/stroom-e2e/bin/python tests/e2e/explore.py
"""
import math, subprocess, time, urllib.request, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import run
from playwright.sync_api import sync_playwright

NOTES = []


def note(s):
    NOTES.append(s); print('  ·', s, flush=True)


def house(app):
    """a rectangular house: 4 outside walls by typed lengths, two rooms, doors, windows"""
    app.reset(); app.key('w')
    app.click(0, 0); app.move(10, 0.2); app.type("36'"); app.key('Enter')
    app.move(72, 10); app.type("24'"); app.key('Enter')
    app.move(30, 48.2); app.type("36'"); app.key('Enter')
    app.move(0.2, 20); app.click(0.1, 0.2)              # closes on the start
    app.click(30, 0.1); app.click(30, 48)              # an inside wall, wall to wall
    app.key('Escape'); app.key('v')
    app.p.mouse.dblclick(*app.scr(15, 48)); app.p.mouse.dblclick(*app.scr(30, 30))
    app.p.keyboard.down('Alt'); app.p.mouse.dblclick(*app.scr(50, 0)); app.p.mouse.dblclick(*app.scr(15, 0)); app.p.keyboard.up('Alt')
    st = app.state(); A = app.ev('({ rooms: window.__rg.A.rooms.map(r => r.name + " " + Math.round(r.area) + " sf"), hard: window.__rg.A.hard })')
    note(f'house: walls={len(run.walls(st))}, doors={len(st["doors"])}, windows={len(st["wins"])}, rooms={A["rooms"]}')
    return app.shot('E1_house')


def angled(app):
    """an angled plan: a 30 degree wing off a square block, drawn with inferences"""
    app.reset(); app.key('w')
    app.click(0, 0); app.move(10, 0.2); app.type("24'"); app.key('Enter')
    app.move(48, 10); app.type("20'"); app.key('Enter')
    a = math.radians(-30); app.move(48 + 10 * math.cos(a), 40 - 10 * math.sin(a)); app.type("16'"); app.key('Enter')
    p = app.ev('window.__rg.ui.chain')
    a2 = math.radians(60); app.move(p[0] + 10 * math.cos(a2), p[1] + 10 * math.sin(a2)); app.type("12'"); app.key('Enter')
    app.move(0.3, 50); app.click(0.2, 45)
    app.move(0.1, 20); app.click(0.1, 0.1)
    app.key('Escape'); app.key('v')
    st = app.state(); W = run.walls(st)
    note(f'angled: walls={len(W)}, angles={[round(math.degrees(math.atan2(-(w["y2"]-w["y1"]), w["x2"]-w["x1"])) % 360, 1) for w in W]}, rooms={app.ev("window.__rg.A.rooms.length")}')
    return app.shot('E2_angled')


def curved(app):
    """curved outside walls: straight, then tangent arcs back"""
    app.reset(); app.key('w')
    app.click(0, 0); app.move(10, 0.2); app.type("30'"); app.key('Enter')
    app.key('a'); app.click(72, 30)
    app.key('w'); app.move(40, 48.3); app.type("20'"); app.key('Enter')
    app.key('a'); app.click(0.1, 0.1)
    app.key('Escape'); app.key('v')
    st = app.state(); W = run.walls(st)
    note(f'curved: walls={len(W)}, curved={sum(1 for w in W if w.get("bulge"))}, rooms={app.ev("window.__rg.A.rooms.map(r => Math.round(r.area))")}')
    app.p.mouse.dblclick(*app.scr(30, 0)); app.p.keyboard.down('Alt')
    c = app.ev('(async () => { const m = await import("/src/walls.js"); const w = Object.values(window.__rg.state.walls).find(w => w.bulge); return m.pointAt(m.centerline(w), 0.5); })()')
    app.p.mouse.dblclick(*app.scr(*c)); app.p.keyboard.up('Alt')
    note(f'curved: window on the curve={len(app.state()["wins"])}')
    return app.shot('E3_curved')


def apartment(app):
    """a furnished apartment: rooms, then furniture from the tray, rotated, mirrored, duplicated, backed onto walls"""
    app.reset(run.room(0, 0, 48, 32) + [{'t': 'addWall', 'id': 'p1', 'x1': 24, 'y1': 0, 'x2': 24, 'y2': 32},
                                         {'t': 'addDoor', 'id': 'd1', 'wall': 'p1', 's': 20, 'width': 5, 'swing': 1, 'hinge': 0},
                                         {'t': 'addDoor', 'id': 'd2', 'wall': 'rS', 's': 6, 'width': 6, 'swing': -1, 'hinge': 0}])
    def tray(name, at):
        b = app.p.locator(f'.ti-btn[data-type="{name}"]'); bb = b.bounding_box()
        app.p.mouse.move(bb['x'] + 20, bb['y'] + 10); app.p.mouse.down(); sx, sy = app.scr(*at); app.p.mouse.move(sx, sy, steps=10); app.p.mouse.up()
        return app.sel()[0] if app.sel() else None
    bed = tray('bed_queen', (8, 10)); app.key('r')
    b2 = app.p.locator('#fAl'); b2.click()
    sofa = tray('sofa', (36, 20)); app.key('Meta+d')
    app.drag((app.state()['furn'][app.sel()[0]]['x'] + 2, app.state()['furn'][app.sel()[0]]['y'] + 2), (36, 6))
    app.key('m')
    st = app.state()
    issues = app.ev('window.__rg.A.checks.filter(c => c.level === "hard").map(c => c.msg)')
    note(f'apartment: furniture={[f["type"] for f in st["furn"].values()]}, problems={issues}')
    return app.shot('E4_apartment')


def bathroom(app):
    """a bathroom with a glazed shower: two glass walls and a glass door"""
    app.reset(run.room(0, 0, 18, 14, 'b') + [{'t': 'addDoor', 'id': 'bd', 'wall': 'bS', 's': 2, 'width': 5, 'swing': 1, 'hinge': 0}])
    app.key('w'); app.click(10, 0.1); app.move(10.2, 5); app.type("3'6"); app.key('Enter'); app.click(18, 7.1); app.key('v')
    ids = [w['id'] for w in run.walls(app.state()) if not w['id'].startswith('b')]
    for wid in ids:
        w = app.state()['walls'][wid]; app.click((w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2); app.p.select_option('#wKind', 'glass')
    w = app.state()['walls'][ids[1]]
    app.p.mouse.dblclick(*app.scr((w['x1'] + w['x2']) / 2, (w['y1'] + w['y2']) / 2))
    if app.sel() and app.sel()[0] in app.state()['doors']: app.p.select_option('#oGl', '1')
    else: note('bathroom: no door fitted the 4 ft shower front')
    def tray(name, at):
        b = app.p.locator(f'.ti-btn[data-type="{name}"]'); bb = b.bounding_box()
        app.p.mouse.move(bb['x'] + 20, bb['y'] + 10); app.p.mouse.down(); sx, sy = app.scr(*at); app.p.mouse.move(sx, sy, steps=10); app.p.mouse.up()
    tray('toilet', (3, 2)); tray('vanity', (6, 12))
    st = app.state()
    note(f'bathroom: glass walls={[st["walls"][i].get("kind") for i in ids]}, rooms={app.ev("window.__rg.A.rooms.map(r => r.name)")}, problems={app.ev("window.__rg.A.checks.filter(c => c.level === `hard`).map(c => c.msg)")}')
    s1 = app.shot('E5_bathroom')
    app.key('3'); app.p.wait_for_timeout(900); s2 = app.shot('E5_bathroom_3d'); app.key('3')
    return [s1, s2]


def curtain(app):
    """a building with curtain-wall glazing on its street side"""
    app.reset(run.room(0, 0, 60, 36))
    app.click(30, 0); app.p.select_option('#wKind', 'curtain'); app.p.fill('#gDiv', '54'); app.p.press('#gDiv', 'Enter')
    app.p.fill('#gTr', '30, 96'); app.p.press('#gTr', 'Enter')
    app.click(60, 18); app.p.select_option('#wKind', 'curtain')
    app.p.fill('#wH', '144'); app.p.press('#wH', 'Enter')
    st = app.state()
    note(f'curtain: kinds={[w.get("kind") for w in run.walls(st)]}, panel={app.ev("document.querySelector(`#sel .muted`)?.textContent")}')
    s1 = app.shot('E6_curtain')
    app.key('3'); app.p.wait_for_timeout(900); s2 = app.shot('E6_curtain_3d'); app.key('3')
    return [s1, s2]


def multilevel(app):
    """a multilevel structure: is there a way to add a level?"""
    app.reset(run.room(0, 0, 40, 28))
    found = app.ev('[...document.querySelectorAll("button, select, [title]")].map(b => (b.title || b.textContent || "").toLowerCase()).filter(t => /level|storey|floor|stor/.test(t))')
    note(f'multilevel: controls mentioning levels/floors={found or "none"} (levels are not built yet)')
    return app.shot('E7_multilevel')


def main():
    port = run.free_port(); srv = subprocess.Popen(['python3', str(run.ROOT / 'tools/serve.py'), str(port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(0.5)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', headless=True); pg = b.new_page(viewport={'width': 1440, 'height': 900})
            app = run.App(pg, url)
            run.App.reset.__defaults__ = (None, 7, 330, 170, None)    # zoomed out: the whole building in view
            for fn in [house, angled, curved, apartment, bathroom, curtain, multilevel]:
                print(fn.__name__, '-', fn.__doc__, flush=True)
                try: print('  shot:', fn(app))
                except Exception as e: note(f'{fn.__name__}: ERROR {e.__class__.__name__}: {str(e).splitlines()[0][:200]}')
                if app.errors: note(f'{fn.__name__}: page errors {app.errors[:2]}'); app.errors.clear()
            b.close()
    finally:
        srv.terminate()


if __name__ == '__main__':
    main()
