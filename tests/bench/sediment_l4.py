"""Benchmark 1, attempt 1: SEDIMENT Level 4 (a typical hotel floor), redrawn in Stroom by mouse and keyboard against the Floorform
reference (sediment-l4-reference.json, the owner's design). Metres become feet; its own address gives a dead canvas (D-001), so the floor is drawn on a stand-in lot."""
import sys, json, math, subprocess, time
from pathlib import Path
import os; RUN = os.environ.get('RUN', 'latest')      # e.g. RUN=run3; earlier runs are evidence and are never overwritten
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; PORT = 8822; REF = json.load(open(Path(__file__).parent / 'sediment-l4-reference.json'))
C = 1 / 0.1524; X0, Y0 = -8, 9.7
T = lambda p: ((p[0] - X0) * C, (p[1] - Y0) * C)
srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
INFO = '({walls:Object.keys(window.__rg.state.walls).length,doors:Object.keys(window.__rg.state.doors).length,furn:Object.keys(window.__rg.state.furn||window.__rg.state.furniture||{}).length,rooms:window.__rg.A.rooms.length,names:Object.entries(window.__rg.A.rooms.reduce((a,r)=>{const k=r.name.replace(/ \\d+$/,"");a[k]=(a[k]||0)+1;return a},{}))})'
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
        u = User(pg, ROOT / f'docs/deficiencies/shots{"" if RUN == "run1" else "-" + RUN}'); pg.goto(f'http://127.0.0.1:{PORT}/?old'); pg.wait_for_function('window.__rg && window.__rg.A')
        u.step('start without a site', lambda: u.read('({start_card:!document.getElementById("start").hidden, text:document.getElementById("start").innerText.slice(0,200)})'))
        u.shot('S0-start')
        def site():
            u.css('#startQ'); u.type('110 E High St, Oxford, OH'); u.css('#startGo')
            pg.wait_for_function('window.__rg.ui.siteGeo || (!document.getElementById("startGo").disabled && document.getElementById("startMsg").innerText)', timeout=90000)
            return u.read('({toast:document.getElementById("toast").innerText, lot:!!window.__rg.ui.siteGeo?.lot, buildings:window.__rg.ui.siteGeo?.buildings?.length, card:!document.getElementById("start").hidden, at:window.__rg.ui.siteData?.query?.matched})')
        u.step('find the real address', site); u.shot('S0b-site')
        u.step('the canvas is dead (scale is infinite): press Fit the plan', lambda: (u.css('#bFit'), u.scale())[1])
        def reload(): pg.reload(); pg.wait_for_function('window.__rg && window.__rg.A'); return str(u.scale())
        u.step('reload the page', reload)
        def standin():      # not SEDIMENT's site: a covered lot, only to get a working canvas
            u.css('#siteQ'); pg.keyboard.press('Meta+a'); u.type('1298040010004'); u.key('Enter'); pg.wait_for_function('window.__rg.ui.siteGeo?.lot', timeout=90000); pg.wait_for_timeout(500); return u.scale()
        u.step('stand-in lot (Houston) to get a canvas', standin)
        W, D = 33.8 * C, 34.6 * C; r = 1.236 * C; r2 = 0.6 * C
        u.step('zoom to the floor plate', lambda: u.zoom_to(-10, -10, W + 10, D + 10))
        def outline():
            u.key('w'); u.click(r, 0); u.click(W - r2, 0); u.key('a'); u.click(W, r2); u.key('w'); u.click(W, D - r2); u.key('a'); u.click(W - r2, D)
            u.key('w'); u.click(r, D); u.key('a'); u.click(0, D - r); u.key('w'); u.click(0, r); u.key('a'); u.click(r, 0); u.key('Escape'); u.key('Escape'); u.key('v')
            return u.read(INFO)
        u.step('outline with four rounded corners', outline); u.shot('S1-outline')
        straight = [w for w in REF['walls'] if len(w[1]) == 2]; curvy = [w for w in REF['walls'] if len(w[1]) > 2]
        miss, ts, got = [], [], 0
        def inner():
            for i, (wid, pts, t) in enumerate(straight):
                a, c = T(pts[0]), T(pts[1]); time.sleep(.55); t0 = time.time(); u.key('w'); u.click(*a); time.sleep(.55); u.click(*c); u.key('Escape'); u.key('Escape'); u.read('1'); ts.append(time.time() - t0)
            u.key('v'); E = [((w['x1'], w['y1']), (w['x2'], w['y2'])) for w in u.state()['walls'].values()]
            for wid, pts, t in straight:
                a, c = T(pts[0]), T(pts[1]); d = min(min(max(math.dist(a, e[0]), math.dist(c, e[1])), max(math.dist(a, e[1]), math.dist(c, e[0]))) for e in E); miss.append(d * 6)
            m = sorted(miss)
            return {'asked': len(straight), 'within_3in': sum(x <= 3 for x in m), 'within_12in': sum(x <= 12 for x in m), 'median_in': round(m[len(m) // 2], 1), 's_per_wall_first10': round(sum(ts[:10]) / 10 - .55, 2), 's_per_wall_last10': round(sum(ts[-10:]) / 10 - .55, 2), **u.read(INFO), 'toast': u.toast()}
        u.step('102 straight partitions, click to click', inner); u.shot('S2-partitions')
        def devs(ref, P):      # how far the reference points stray from a drawn path, in inches
            def d(q): return min(math.dist(q, (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)) for a, b in zip(P, P[1:]) for k in [max(0, min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (math.dist(a, b) ** 2 or 1)))])
            return max(d(T(q)) for q in ref) * 6
        path = lambda i: u.read(f"window.__rg.A.geo.walls.get('{i}').P")
        quarter = [w for w in curvy if len(w[1]) < 20]; big = [w for w in curvy if len(w[1]) >= 20][0]
        def quarters():      # three clicks each with the curve tool, zoomed in on it as a person would
            out, made = [], []
            for wid, pts, t in quarter:
                q = [T(pts[0]), T(pts[len(pts) // 2]), T(pts[-1])]; cx, cy = q[1]; u.zoom_to(cx - 10, cy - 8, cx + 10, cy + 8); n0 = set(u.state()['walls'])
                u.key('c'); [u.click(*p) for p in q]; u.key('Enter') if u.read('window.__rg.ui.chain') else None; u.key('v')
                new = [i for i in u.state()['walls'] if i not in n0]; made.append(len(new)); out.append(round(devs(pts, path(new[-1])), 1) if new else None)
            ok = sorted(x for x in out if x is not None); u.zoom_to(-10, -10, W + 10, D + 10)
            return {'asked': len(quarter), 'drawn': len(ok), 'walls_made': made, 'within_1in': sum(x <= 1 for x in ok), 'within_3in': sum(x <= 3 for x in ok), 'median_in': ok[len(ok) // 2], 'worst_in': ok[-1]}
        u.step('29 quarter-round wall ends, three clicks each', quarters)
        def atrium_edge():
            pts = big[1][:-1]; N = 16; idx = [round(i * len(pts) / N) % len(pts) for i in range(N)]; q = [T(pts[i]) for i in idx]; xs = [p[0] for p in q]; ys = [p[1] for p in q]; u.zoom_to(min(xs) - 6, min(ys) - 6, max(xs) + 6, max(ys) + 6); n0 = set(u.state()['walls'])
            u.key('c'); u.css('[data-dk=guard]'); [u.click(*p) for p in q + q[:1]]; u.key('v'); new = [i for i in u.state()['walls'] if i not in n0]; w = u.state()['walls'][new[0]]; u.shot('S2b-atrium')
            r = {'points_clicked': N, 'reference_points': len(pts), 'walls_made': len(new), 'closed': w['x1'] == w['x2'] and w['y1'] == w['y2'], 'worst_in': round(devs(big[1], path(new[0])), 1)}; u.zoom_to(-10, -10, W + 10, D + 10); u.key('w'); u.css('[data-dk=wall]'); u.key('v'); return r
        u.step('the atrium edge: one loop through 16 points', atrium_edge)
        def doors():
            n0 = u.read('Object.keys(window.__rg.state.doors).length'); walls = {w[0]: w for w in REF['walls']}; k = 0
            for d in REF['doors']:
                w = walls.get(d['host']['id']);
                if not w: continue
                a, c = T(w[1][0]), T(w[1][1]); L = math.dist(a, c); s = d['u'] * C / L if L else 0
                u.dbl(a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s); k += 1
            return {'tried': k, 'made': u.read('Object.keys(window.__rg.state.doors).length') - n0, 'toast': u.toast(), **u.read(INFO)}
        u.step('18 room doors by double-click', doors)
        u.step('lift, shaft, atrium void, curtain-wall edge, terrace slab', lambda: u.read('({tools:[...document.querySelectorAll(".float button[title]")].map(b=>b.title.slice(0,46))})')); u.shot('S3-doors')
        def atrium():
            r = u.read('(() => { const r = [...window.__rg.A.rooms].sort((a, b) => b.area - a.area)[0]; return [r.label.x, r.label.y]; })()'); u.key('Escape'); u.click(*r); pg.fill('#rmN', 'Gallery'); pg.keyboard.press('Enter'); u.n['keys'] += 8
            return u.read('window.__rg.A.rooms.filter((r) => r.said).map((r) => [r.name, Math.round(r.area)])')
        u.step('name the big space', atrium)
        def levels():
            t = time.time(); pg.fill('#repN', '4'); u.n['keys'] += 1; u.css('#repGo'); u.read('1')
            return {'s': round(time.time() - t, 2), 'per_level': u.read('window.__rg.project.levelOrder.map((id) => { const s = window.__rg.levelState(id); return [Object.keys(s.walls).length, Object.keys(s.doors).length]; })'), **u.read(INFO)}
        u.step('repeat the floor on 4 more levels', levels); u.shot('S4-level-above')
        def d3(): t = time.time(); u.key('3'); pg.wait_for_timeout(300); u.css('#bWhole'); u.read('1'); s = time.time() - t; pg.wait_for_timeout(1000); return round(s, 1)
        u.step('whole building in 3D', d3); u.shot('S5-3d')
        print('TOTAL', u.n, 'errors', u.errors); json.dump({'log': u.log, 'total': u.n}, open(ROOT / f'docs/deficiencies/sediment-l4-{RUN}.json', 'w'), indent=1); b.close()
finally: srv.terminate()
