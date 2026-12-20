"""BAY-01: an entrance whose opening is not cut. Test data, not a real building. Real input only. OUT=folder python tests/bench/bay01_door.py"""
import json, os, sys
from pathlib import Path
sys.argv = [sys.argv[0], 'none']; src = (Path(__file__).parent / 'bay01.py').read_text().split('\ntry:\n')[0]; exec(compile(src, str(Path(__file__).parent / 'bay01.py'), 'exec'))
LOOK = "() => { const g = window.__rg; return { cut: Object.fromEntries(g.A.wins.map(w => [w.id.split('-')[1], w.valid])), doors: g.A.doors.filter(d => d.inside).map(d => [d.inside.split('-')[1], d.valid]), red: g.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg) }; }"
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p; opened(u, OUT / 'rooms-walls.json'); near(u, (20, 60), 8); u.click(20, 60); u.css('#wElev'); pg.wait_for_timeout(400); pg.click('[data-sh]:not(.on)')
        e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; pg.mouse.move(e['x'] + 300, g); pg.mouse.down(); pg.mouse.move(e['x'] + 340, g - 40, steps=4); pg.mouse.move(e['x'] + 380, g - 80, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
        for k, v in (('width', "10'"), ('head', "8'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(120)
        u.css('[data-n="4"]'); pg.wait_for_timeout(300); u.css('#evX'); free(u); near(u, (60, 60), 8); u.click(60, 60); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(500); u.css('#evDoor'); pg.wait_for_timeout(200)
        for k, v in (('dw', "3'"), ('dh', "7'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(120)
        out = {'4 in the row': u.read(LOOK)}; pg.locator('[data-n="5"]').scroll_into_view_if_needed(); u.css('[data-n="5"]'); pg.wait_for_timeout(400); u.css('#evX'); free(u); out['5 in the row'] = u.read(LOOK); u.css('#bFit'); pg.wait_for_timeout(400); u.shot('door-plan')
        u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); out['IFC window'] = pg.inner_text('.ifc-lists')[:420]
        with pg.expect_download() as d: u.css('#ifcGo')
        d.value.save_as(OUT / 'door.ifc'); print(json.dumps(out, indent=1)); (OUT / 'door.json').write_text(json.dumps(out, indent=1)); print(u.errors, blocked); b.close()
finally: srv.terminate()
