"""BAY-05 test data, not a real building: the clear 80 ft hall of bay01 fixtures with two 3 ft piers standing 2 ft out to the street,
their faces exactly 60 in apart (from 318 to 378 in along the front). A 5 ft window drawn by hand, then 4 in a row.
  OUT=folder python tests/bench/bay05_fixture.py   ->  OUT/touch.json
Then: what Stroom says, and what is really clear, as the middle opening is widened from touching both faces to overlapping them."""
import json, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        if len(argv) < 2:
            blank = u.read('JSON.parse(' + DOC + ')')
            W = {'front': (0, 60, 160, 60, 8), 'left': (0, 0, 0, 60, 8), 'right': (160, 60, 160, 0, 8), 'back': (160, 0, 0, 0, 8), 'pierA': (50, 60, 50, 64, 36), 'pierB': (66, 60, 66, 64, 36)}
            p = json.loads(json.dumps(blank)); p['branches']['main']['ops'] = [{'t': 'batch', 'label': 'TEST DATA, not a real building', 'ops': [{'t': 'addWall', 'id': k, 'x1': a, 'y1': c, 'x2': d, 'y2': e, 'thick': t} for k, (a, c, d, e, t) in W.items()]}]; p['head'] = 1
            f = OUT / 'touch-walls.json'; f.write_text(json.dumps({'project': p})); u = window(b); pg = u.p; opened(u, f)
            near(u, (20, 60), 8); u.click(20, 60); u.css('#wElev'); pg.wait_for_timeout(400); pg.click('[data-sh]:not(.on)') if 'arch' == u.read('document.querySelector("[data-sh].on").dataset.sh') else None; e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52
            pg.mouse.move(e['x'] + 300, g - 60); pg.mouse.down(); pg.mouse.move(e['x'] + 340, g - 100, steps=4); pg.mouse.move(e['x'] + 360, g - 130, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
            for k, v in (('width', "5'"), ('head', "7'"), ('sill', "3'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(120)
            u.css('[data-n="4"]'); pg.wait_for_timeout(300); print('touch', json.dumps(u.read(SNAP))[:600]); u.css('#evX'); saved(u, 'touch.json')
        else:      # widen the opening that sits in the 60 in space, by its width field in the elevation; each try undone
            opened(u, OUT / argv[1]); C = json.loads((OUT / 'touch.clear-3.json').read_text()); spans = [(x['from_in'], x['to_in']) for x in C['bays']]
            o = next(o for o in u.state()['wins'].values() if 300 <= (o['s'] + o['width'] / 2) * 6 <= 396); m = (o['s'] + o['width'] / 2) * 6
            near(u, (m / 6, 60), 8); u.click(m / 6, 60); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(800); R = []
            for wi in ('60"', '60.25"', '61"', '66"', '84"', '95"', '96"', '97"', '108"'):
                g0 = u.read('JSON.stringify(window.__rg.state.wins)'); pg.fill('[data-f=width]', wi); pg.press('[data-f=width]', 'Enter'); pg.wait_for_timeout(300)
                q = u.read(f"window.__rg.state.wins['{o['id']}']"); a, w = q['s'] * 6, q['width'] * 6; cov = max(0.0, max([0.0] + [min(a + w, t) - max(a, f) for f, t in spans]))
                A = u.read(f"(() => {{ const A = window.__rg.A, w = A.wins.find(w => w.id === '{o['id']}'); return {{ cut: w && w.valid, red: A.counts.geometry, msgs: A.checks.filter(c => c.kind === 'geometry').map(c => c.msg) }}; }})()")
                r = {'typed': wi, 'width_in': round(w, 3), 'from_in': round(a, 3), 'to_in': round(a + w, 3), 'real_overlap_in': round(w - cov, 3), 'engine_cut': A['cut'], 'geometry_marks': A['red'], 'marks': A['msgs'][:3], 'toast': u.read("document.querySelector('#toast')?.textContent || ''")}
                R.append(r); print(json.dumps(r), flush=True)
                if u.read('JSON.stringify(window.__rg.state.wins)') != g0: u.css('#bUndo'); pg.wait_for_timeout(250)
            (OUT / 'touch.widen.json').write_text(json.dumps({'opening': o['id'], 'tries': R, 'back_to_start': u.read('JSON.stringify(window.__rg.state.wins)') == g0 or None, 'errors': u.errors, 'blocked': sorted(set(blocked))}, indent=1))
        b.close()
finally: srv.terminate()
