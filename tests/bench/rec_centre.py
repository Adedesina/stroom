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
        u = User(pg, ROOT / f'docs/deficiencies/shots{"" if RUN == "run1" else "-" + RUN}'); pg.goto(f'http://127.0.0.1:{PORT}/?old'); pg.wait_for_function('window.__rg && window.__rg.A')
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
        def name():
            u.click(cx, cy + 40); pg.fill('#rmN', 'Event hall'); pg.keyboard.press('Enter'); pg.select_option('#rmU', 'Court'); u.n['keys'] += 12; u.n['clicks'] += 2
            return u.read('window.__rg.A.rooms.map((r) => [r.name, r.tag, Math.round(r.area), r.people])')
        u.step('name the big room and say what it is for', name)
        def court():
            u.zoom_to(cx - 260, cy - 200, cx + 360, cy + 420); u.css('#catOpen'); u.css('[data-type=block]')
            for k, v in (('#fNm', 'Court'), ('#fW', '1128'), ('#fD', '600'), ('#fH', '0')): pg.fill(k, v); pg.keyboard.press('Enter'); u.n['keys'] += len(v) + 1
            for i in range(5): u.key('Meta+c'); u.move(cx - 60 + 200 * (i % 2), cy - 60 + 110 * (i // 2 + 1)); u.key('Meta+v')
            return u.read('({courts: Object.values(window.__rg.state.furn).length, walls: Object.keys(window.__rg.state.walls).length, rooms: window.__rg.A.rooms.length, clashes: window.__rg.A.checks.filter((c) => c.furn).map((c) => c.msg).slice(0, 4)})')
        u.step('six courts as marks on the floor', court); u.shot('R5-courts')
        def up(): u.css('#lvAdd'); return u.read('({slab:window.__rg.stack?.slabs?.map(s=>s?.length), levels:document.getElementById("levels").innerText})')
        u.step('add a second level (track mezzanine)', up)
        def void():
            # a track: a guard 12 ft inside the edge, then open the floor inside it
            u.key('Escape'); u.key('w'); u.css('[data-dk=guard]'); V = [(cx - 150, cy - 20), (cx + 260, cy - 20), (cx + 200, cy + 300), (cx - 20, cy + 300)]
            for q in V + V[:1]: u.click(*q)
            u.key('Escape'); u.key('Escape'); u.key('v'); u.click(cx + 60, cy + 120); u.css('#rmO')
            return u.read('({rooms: window.__rg.A.rooms.map((r) => [r.name, Math.round(r.area), !!r.open]), slab: Math.round(window.__rg.lv.slabArea(window.__rg.stack.slabs[1]) / 4)})')
        u.step('open the floor over the hall: a track round a void', void); u.shot('R6-track')
        u.step('3D, whole building', lambda: (u.key('v'), u.key('3'), pg.wait_for_timeout(1500), u.css('#bWhole'), pg.wait_for_timeout(800), u.read('window.__rg.ui.in3d'))[-1]); u.shot('R4-3d')
        print('TOTAL', u.n, 'errors', u.errors); json.dump(u.log, open(ROOT / f'docs/deficiencies/rec-centre-{RUN}.json', 'w'), indent=1); b.close()
finally: srv.terminate()
