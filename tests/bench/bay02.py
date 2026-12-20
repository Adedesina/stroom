"""BAY-02 fixtures, by real input on copies (test data, not real buildings): a row of tall openings in the front wall, an entrance in the second.
OUT=folder python tests/bench/bay02.py      needs rooms-walls.json and clear-walls.json (bay01.py fixtures). Then: bay01.py run NAME 4 5"""
import json, os, sys
from pathlib import Path
sys.argv = [sys.argv[0], 'none']; src = (Path(__file__).parent / 'bay01.py').read_text().split('\ntry:\n')[0]; exec(compile(src, str(Path(__file__).parent / 'bay01.py'), 'exec'))
LOOK = "() => { const g = window.__rg; return { cut: g.A.wins.filter(w => !w.virtual).map(w => w.valid), entrances: g.A.doors.filter(d => d.inside).map(d => [d.inside, d.valid]), doors: Object.keys(g.state.doors), red: g.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg) }; }"
CASES = {'e-rooms': ('rooms-walls', "10'", 0), 'e-clear': ('clear-walls', "10'", 0), 'e-partial': ('rooms-walls', '237.6"', 0), 'e-second': ('rooms-walls', "10'", 1)}
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True)
        for name, (f, width, back) in CASES.items():
            u = window(b); pg = u.p; opened(u, OUT / f'{f}.json'); near(u, (20, 60), 8); u.click(20, 60); u.css('#wElev'); pg.wait_for_timeout(400); pg.click('[data-sh]:not(.on)')
            e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; pg.mouse.move(e['x'] + 300, g); pg.mouse.down(); pg.mouse.move(e['x'] + 340, g - 40, steps=4); pg.mouse.move(e['x'] + 380, g - 80, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
            for k, v in (('width', width), ('head', "8'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
            u.css('[data-n="4"]'); pg.wait_for_timeout(300); u.css('#evX'); free(u); near(u, (60, 60), 8); u.click(60, 60); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(500); u.css('#evDoor'); pg.wait_for_timeout(200)
            for k, v in (('dw', "3'"), ('dh', "7'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
            u.css('#evX'); free(u)
            if back: near(u, (60, 0), 8); u.dbl(60, 0); pg.wait_for_timeout(400); free(u)
            print(name, json.dumps(u.read(LOOK))); saved(u, f'{name}.json')
        print('errors', u.errors, 'blocked', blocked); b.close()
finally: srv.terminate()
