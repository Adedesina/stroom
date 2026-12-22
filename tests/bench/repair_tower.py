"""Bring a COPY of the drawn tower closer to its reference, through Stroom's own fields and nothing invented:
19.75 in slabs on every level, the straight outer walls and guards on the reference's lines, the true radius at every
rounded corner, the lifts on their places and passing Level 5, the stairs from Level 5 to Level 6 (four flights),
and a door from each to Level 5.
REF=.../SEDIMENT.floorform.json python tests/bench/repair_tower.py IN.json OUT.json   (IN is only read)"""
import json, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; M = json.load(open(os.environ['REF']))['model']; C = 1 / .0254 / 6; T = lambda p: ((p[0] + 16) * C, (58 - p[1]) * C); IN = lambda m: m / .0254
src, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(); assert src != out and not out.exists(), 'write to a new file'
srv = subprocess.Popen([sys.executable, 'tools/serve.py', '8835'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5); done = []; moved = []
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); p = b.new_page(viewport={'width': 1600, 'height': 1000}); p.goto('http://127.0.0.1:8835/?old'); p.wait_for_function('window.__rg && window.__rg.A')
        p.set_input_files('#file', str(src)); p.wait_for_function(f"__rg.project.levelOrder.length === {len(M['levels'])}", timeout=120000); p.wait_for_timeout(1500); ids = p.evaluate('__rg.project.levelOrder')
        pick = lambda i: p.evaluate('(i) => { __rg.ui.selSet.clear(); if (i) __rg.ui.selSet.add(i); __rg.recompute({ keepForks: true }); }', i)
        def fill(q, v): p.fill(q, v); p.press(q, 'Enter'); p.wait_for_timeout(120)
        for n, L in enumerate(M['levels']):
            p.click(f'[data-level="{ids[n]}"]'); p.wait_for_function(f"__rg.project.activeLevel === '{ids[n]}'"); p.wait_for_timeout(400); F = M['floors'][L['id']]
            if n == 0: pick(None); fill('#lvS', f"{round(IN(L['slabT']) * 4) / 4}\""); p.click('#lvSAll'); p.wait_for_timeout(500)
            # a straight outer wall standing a little off its line carries its corners off with it: put it on the line first
            for o, half in ((F, F['wallT'] / 2), (F.get('slab'), .0254)):
                P = [T(q) for q in (o or {}).get('outline') or []]; cen = [sum(q[j] for q in P) / len(P) for j in (0, 1)] if P else None
                for k, a in enumerate(P):
                    c = P[(k + 1) % len(P)]; ax = 0 if abs(a[0] - c[0]) < 1e-6 else 1 if abs(a[1] - c[1]) < 1e-6 else None
                    if ax is None: continue
                    to = a[ax] + math.copysign(half * C, cen[ax] - a[ax]); lo, hi = sorted((a[1 - ax], c[1 - ax]))
                    for i, off in p.evaluate("""([ax, to, lo, hi]) => Object.values(__rg.state.walls).filter((w) => !w.bulge && !w.via && (ax ? w.y1 === w.y2 : w.x1 === w.x2)).map((w) => { const at = ax ? w.y1 : w.x1, s = ax ? [w.x1, w.x2] : [w.y1, w.y2]; return [w.id, at - to, Math.min(...s), Math.max(...s)]; })
                        .filter(([, d, a, b]) => Math.abs(d) > .04 && Math.abs(d) < .5 && b > lo && a < hi && b - a > 3).map(([i, d]) => [i, d])""", [ax, to, lo, hi]):
                        p.evaluate("([id, to]) => __rg.commit({ t: 'moveWall', id, to })", [i, to]); moved.append([L['id'], i, round(off * 6, 2)])
            # the party wall at 282 stood 1.4 in off its line; with the outer wall on its own line that is now more than 3 in at its end
            for e in (e for e in M['elements'] if e['id'] in ('wall_1ff', 'wall_1w1') and e['level'] == L['id']):
                a, c = T(e['pts'][0]), T(e['pts'][1]); i = p.evaluate("([y, x0, x1]) => Object.values(__rg.state.walls).find((w) => w.y1 === w.y2 && Math.abs(w.y1 - y) < .5 && Math.abs(Math.min(w.x1, w.x2) - x0) < 1 && Math.abs(Math.max(w.x1, w.x2) - x1) < 1)?.id", [a[1], a[0], c[0]])
                p.evaluate("([id, to]) => __rg.commit({ t: 'moveWall', id, to })", [i, a[1]]); moved.append([L['id'], i, e['id']])
            for o, half in ((F, F['wallT'] / 2), (F.get('slab'), .0254)):
                for k, r in enumerate((o or {}).get('radius') or []):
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
        # Level 5 is 315 in tall: two turns (four flights), standing over the stairs that arrive there from Level 4
        p.click(f'[data-level="{ids[4]}"]'); p.wait_for_timeout(500)
        for s in p.evaluate("__rg.stack.levels[3].stairPlans.map((s) => s.id)"):
            p.evaluate("""([lid, sid]) => { const s = __rg.stack.levels[3].stairPlans.find((x) => x.id === sid), st = __rg.levelState(lid).stairs[sid]; __rg.commit({ t: 'addStair', id: sid + '5', x: st.x, y: st.y, a: st.a, width: st.width, tread: st.tread, shape: 'U', side: st.side, turns: 2 }); }""", [ids[3], s])
        # one 36 in door from each stair's landing to the floor (owner, 2026-12-19). Both open outward, so no leaf sweeps a landing:
        # the north one between the stair and the curved wall, hung on its far jamb; the south one where the levels above and below have theirs
        p.click(f'[data-level="{ids[4]}"]'); p.wait_for_timeout(500)
        for i, x, y, south in (('dstairN5', 181.5, 138.5, False), ('dstairS5', 143.667, 287.75, True)):
            ok = p.evaluate("""([id, x, y, south]) => { const w = Object.values(__rg.state.walls).find((w) => w.thick > 11 && Math.abs(w.x1 - w.x2) < .01 && Math.abs(w.x1 - x) < .3 && Math.min(w.y1, w.y2) <= y && Math.max(w.y1, w.y2) >= y + 6), down = w.y2 > w.y1;
                __rg.commit({ t: 'addDoor', id, wall: w.id, s: Math.round((down ? y - w.y1 : w.y1 - y - 6) * 1e6) / 1e6, width: 6, swing: down ? 1 : -1, hinge: south === down ? 1 : 0 }); const g = __rg.A.doors.find((g) => g.id === id); return g.valid && g.tip[0] < x; }""", [i, x, y, south]); done.append(['door', i, 'ok' if ok else 'refused'])
        pick(None)
        with p.expect_download() as d: p.click('#bExport')
        d.value.save_as(out); b.close()
finally: srv.terminate()
print('walls put on their line (in off before):', moved)
print(json.dumps([x for x in done if x[2] != 'ok'], indent=0), sum(x[2] == 'ok' for x in done), 'corners set')
