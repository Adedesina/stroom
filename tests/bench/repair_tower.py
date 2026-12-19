"""Bring a COPY of the drawn tower closer to its reference, through Stroom's own fields and nothing invented:
19.75 in slabs on every level, the true radius at every rounded corner, the lifts on their places and passing Level 5.
REF=.../SEDIMENT.floorform.json python tests/bench/repair_tower.py IN.json OUT.json   (IN is only read)"""
import json, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; M = json.load(open(os.environ['REF']))['model']; C = 1 / .0254 / 6; T = lambda p: ((p[0] + 16) * C, (58 - p[1]) * C); IN = lambda m: m / .0254
src, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(); assert src != out and not out.exists(), 'write to a new file'
srv = subprocess.Popen([sys.executable, 'tools/serve.py', '8835'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5); done = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); p = b.new_page(viewport={'width': 1600, 'height': 1000}); p.goto('http://127.0.0.1:8835/'); p.wait_for_function('window.__rg && window.__rg.A')
        p.set_input_files('#file', str(src)); p.wait_for_function(f"__rg.project.levelOrder.length === {len(M['levels'])}", timeout=120000); p.wait_for_timeout(1500); ids = p.evaluate('__rg.project.levelOrder')
        pick = lambda i: p.evaluate('(i) => { __rg.ui.selSet.clear(); if (i) __rg.ui.selSet.add(i); __rg.recompute({ keepForks: true }); }', i)
        def fill(q, v): p.fill(q, v); p.press(q, 'Enter'); p.wait_for_timeout(120)
        for n, L in enumerate(M['levels']):
            p.click(f'[data-level="{ids[n]}"]'); p.wait_for_function(f"__rg.project.activeLevel === '{ids[n]}'"); p.wait_for_timeout(400); F = M['floors'][L['id']]
            if n == 0: pick(None); fill('#lvS', f"{round(IN(L['slabT']) * 4) / 4}\""); p.click('#lvSAll'); p.wait_for_timeout(500)
            for o, half in ((F, F['wallT'] / 2), (F.get('slab'), .0254)):
                for k, r in enumerate(o['radius'] if o else []):
                    if not r: continue
                    P = [T(q) for q in o['outline']]; a, q, c = P[k - 1], P[k], P[(k + 1) % len(P)]; d = math.sqrt(2) * (r * C) - r * C; u = [(a[j] - q[j]) / math.dist(a, q) + (c[j] - q[j]) / math.dist(c, q) for j in (0, 1)]; z = math.hypot(*u); m = [q[j] + u[j] / z * (d + half * C) for j in (0, 1)]
                    w = p.evaluate("""([x, y]) => { let best = null; for (const [id, g] of __rg.A.geo.walls) { const w = __rg.state.walls[id]; if (!w || !(w.bulge || w.via) || (w.x1 === w.x2 && w.y1 === w.y2)) continue; for (const q of g.P) { const e = Math.hypot(q[0] - x, q[1] - y); if (e < 1 && (!best || e < best[1])) best = [id, e]; } } return best && best[0]; }""", m)
                    if not w: done.append([L['id'], k, 'no curve there']); continue
                    pick(w)
                    if not p.query_selector('#wR'): done.append([L['id'], k, 'not a corner between two straight walls', w]); continue
                    fill('#wR', f'{IN(r - half):.4f}"'); got = p.evaluate('(i) => __rg.state.walls[i].bulge', w); done.append([L['id'], k, 'ok' if got else 'refused: ' + p.inner_text('#toast')])
        p.click(f'[data-level="{ids[0]}"]'); p.wait_for_timeout(500)
        for e in (e for e in M['elements'] if e['type'] == 'lift'):
            x = p.evaluate('([x, y]) => { const c = (l) => { const o = (l.pl || l).outline; return [(o[0][0] + o[2][0]) / 2, (o[0][1] + o[2][1]) / 2]; }; return __rg.stack.levels[0].lifts.map((l) => [(l.pl || l).id, c(l)]).sort((a, b) => Math.hypot(a[1][0] - x, a[1][1] - y) - Math.hypot(b[1][0] - x, b[1][1] - y))[0]; }', T(e['at'])); t = T(e['at']); dv = [t[0] - x[1][0], t[1] - x[1][1]]
            pick(x[0]); p.evaluate("([id, dx, dy]) => __rg.commit({ t: 'xform', stairs: [id], m: [1, 0, 0, 1, dx, dy], label: 'Moved a lift' })", [x[0], *dv]); p.wait_for_timeout(200)
            for s in e['noStop']:
                q = f'[data-stop="{ids[[l["id"] for l in M["levels"]].index(s)]}"]'
                if 'on' in (p.get_attribute(q, 'class') or ''): p.click(q); p.wait_for_timeout(200)
            done.append(['lift', e['mark'], [round(v * 6, 1) for v in dv]])
        pick(None)
        with p.expect_download() as d: p.click('#bExport')
        d.value.save_as(out); b.close()
finally: srv.terminate()
print(json.dumps([x for x in done if x[2] != 'ok'], indent=0), sum(x[2] == 'ok' for x in done), 'corners set')
