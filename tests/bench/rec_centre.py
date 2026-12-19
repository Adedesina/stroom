"""Benchmark 2, attempt 1: an original recreation centre at Cary's programme scale, on Harris County parcel 1298040010004
(Cypresswood, Houston). Real input only. Programme numbers from Sasaki's public page; the plan is Stroom's own test."""
import sys, json, math, subprocess, time, urllib.request
from pathlib import Path
import os; RUN = os.environ.get('RUN', 'latest')      # e.g. RUN=run3; earlier runs are evidence and are never overwritten
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; PORT = 8821
srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
FT = 2   # cells per foot
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
        u = User(pg, ROOT / f'docs/deficiencies/shots{"" if RUN == "run1" else "-" + RUN}'); pg.goto(f'http://127.0.0.1:{PORT}/'); pg.wait_for_function('window.__rg && window.__rg.A')
        def load():
            u.css('#startQ'); u.type('1298040010004'); u.css('#startGo')
            pg.wait_for_function('window.__rg.ui.siteGeo || (!document.getElementById("startGo").disabled && document.getElementById("startMsg").innerText)', timeout=60000)
            return u.read('({msg:document.getElementById("startMsg").innerText, lot:window.__rg.ui.siteGeo?.lot?.P?.length, b:window.__rg.ui.siteGeo?.buildings?.length, radius_ft:window.__rg.ui.siteGeo?.radius/2, scale:window.__rg.view.scale})')
        u.step('load the lot by its parcel number', load); u.shot('R1-site')
        P = u.read('window.__rg.ui.siteGeo.lot.P'); xs = [p[0] for p in P]; ys = [p[1] for p in P]
        print('lot ft', (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2, 'x', min(xs), max(xs), 'y', min(ys), max(ys))
        json.dump(P, open(sys.argv[1] if len(sys.argv) > 1 else os.devnull, 'w'))
        u.step('zoom to the whole lot', lambda: u.zoom_to(min(xs), min(ys), max(xs), max(ys)))
        # the building: three straight sides and one arc that follows the ramp
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        B = [(cx - 200, cy - 60), (cx + 300, cy - 60), (cx + 220, cy + 340), (cx - 20, cy + 340)]
        def mass():
            u.key('w'); u.click(*B[0]); u.move(B[1][0], B[1][1]); u.type("250'"); u.key('Enter')
            u.click(*B[2]); u.click(*B[3]); u.key('a'); u.click(*B[0]); u.key('Escape'); u.key('Escape'); u.key('v')
            s = u.state(); return {'walls': [(round(math.dist((w['x1'], w['y1']), (w['x2'], w['y2'])) / 2, 1), round(w.get('bulge') or 0, 3)) for w in s['walls'].values()], 'rooms': u.read('window.__rg.A.rooms.map(r=>r.name+" "+Math.round(r.area)+" sf")'), 'toast': u.toast()}
        u.step('draw the mass: 3 straight walls and an arc along the ramp', mass); u.shot('R2-mass')
        def follow():
            u.key('a'); d = min(P, key=lambda p: math.dist(p, (min(xs), cy))); u.move(*d); s = u.read('window.__rg.ui.snap && ({kind:window.__rg.ui.snap.kind,label:window.__rg.ui.snap.label})'); u.key('Escape'); u.key('v'); return s
        u.step('make the arc follow the curved lot line (snap on it)', follow)
        def aim():      # where do clicks land, zoomed out on the whole lot? (walls of this attempt, against what was aimed at)
            W = [w for w in u.state()['walls'].values()]; E = [(w['x1'], w['y1']) for w in W] + [(w['x2'], w['y2']) for w in W]
            return [round(min(math.dist(q, e) for e in E) / 2, 1) for q in B]
        u.step('feet between each corner aimed at and the corner drawn', aim)
        def height(v):
            u.css('#lvH', 2000) if u.read('!!document.getElementById("lvH")') else None
            ids = u.read('[...document.querySelectorAll("#sel input")].map(i=>[i.id,i.value])'); hid = next((i for i, x in ids if 'lv' in i and i != 'lvName'), None)
            pg.fill('#' + hid, v); pg.keyboard.press('Enter'); u.n['keys'] += len(v) + 1
            return {'asked': v, 'level_is_in': u.read('window.__rg.project.compartments[window.__rg.project.activeLevel].height || 120'), 'toast': u.toast()}
        u.step('storey height for an arena', lambda: height("45'"))
        u.step('look for a court in the tray', lambda: u.read('[...document.querySelectorAll("#tray .ti-btn")].map(b=>b.innerText.split("\\n")[0])'))
        u.step('name the big room "Event hall"', lambda: u.read('({inputs:[...document.querySelectorAll("#sel input,#sel select")].map(i=>i.id), rooms:window.__rg.A.rooms.map(r=>r.name)})'))
        def courts():
            # a court as the only thing available: 4 walls of 94 x 50 ft, then copies
            x, y = cx - 90, cy - 20; u.zoom_to(x - 20, y - 20, x + 220, y + 130); u.key('w'); u.click(x, y)
            for dx, dy, L in ((60, 0, "94'"), (0, 60, "50'"), (-60, 0, "94'")):
                q = u.read('window.__rg.ui.chain'); u.move(q[0] + dx, q[1] + dy); u.type(L); u.key('Enter')
            u.click(x, y); u.key('Escape'); u.key('v')
            return u.read('({walls:Object.keys(window.__rg.state.walls).length,rooms:window.__rg.A.rooms.map(r=>r.name+" "+Math.round(r.area)+" sf"),hard:(window.__rg.A.hard||[]).length||window.__rg.A.hard})')
        u.step('fake a basketball court with walls', courts); u.shot('R3-court')
        def twelve():
            x, y = cx - 90, cy - 20; u.zoom_to(cx - 200, cy - 100, cx + 620, cy + 1000); u.drag((x - 12, y - 12), (x + 200, y + 112)); n = len(u.read('[...window.__rg.ui.selSet]')); ts = []
            for i in range(11):
                u.key('Meta+c'); u.move(cx - 90 + 100 + 200 * ((i + 1) % 3), cy + 300 + 120 * ((i + 1) // 3)); t = time.time(); u.key('Meta+v'); u.read('1'); ts.append(round(time.time() - t, 2))
            return {'selected': n, 'walls': u.read('Object.keys(window.__rg.state.walls).length'), 'rooms': u.read('window.__rg.A.rooms.length'), 'secs': ts, 'toast': u.toast()}
        u.step('12 courts by copy and paste', twelve); u.shot('R5-courts')
        def up(): u.css('#lvAdd'); return u.read('({slab:window.__rg.stack?.slabs?.map(s=>s?.length), levels:document.getElementById("levels").innerText})')
        u.step('add a second level (track mezzanine)', up)
        u.step('open the floor over the hall (void)', lambda: u.read('({tools:[...document.querySelectorAll(".float button[title]")].map(b=>b.title.slice(0,40)).filter(t=>/void|open|slab|floor|hole/i.test(t))})'))
        u.step('3D, whole building', lambda: (u.key('v'), u.key('3'), pg.wait_for_timeout(1500), u.css('#bWhole'), pg.wait_for_timeout(800), u.read('window.__rg.ui.in3d'))[-1]); u.shot('R4-3d')
        print('TOTAL', u.n, 'errors', u.errors); json.dump(u.log, open(ROOT / f'docs/deficiencies/rec-centre-{RUN}.json', 'w'), indent=1); b.close()
finally: srv.terminate()
