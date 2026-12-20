"""BAY-01, the ways out one by one, and what a smaller number does to an opening with something of its own. Real input only.
OUT=folder python tests/bench/bay01_ways.py   (needs rooms.json and clear.json from bay01.py fixtures)"""
import json, os, sys
from pathlib import Path
sys.argv = [sys.argv[0], 'none']; src = (Path(__file__).parent / 'bay01.py').read_text().split('\ntry:\n')[0]; exec(compile(src, str(Path(__file__).parent / 'bay01.py'), 'exec'))
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); out = {}
        def enter(u, i=1):
            free(u); s = u.state(); r = next(iter(s['rows'].values())); o = next(o for o in s['wins'].values() if o['i'] == i); m = o['s'] + o['width'] / 2; near(u, (m, 60), 8); u.click(m, 60); u.p.wait_for_timeout(250); u.key('i'); u.p.wait_for_timeout(600)
        tell = lambda u: {'saved': u.read(DOC) != d0, 'preview': u.read('!!window.__rg.preview && Object.values(window.__rg.preview.s.rows)[0].n'), 'elevation open': u.p.locator('#evC').count(), 'selected': u.read('window.__rg.ui.sel')}
        u = window(b); opened(u, OUT / 'rooms.json'); enter(u); d0 = u.read(DOC); c = u.p.locator('[data-n="5"]'); c.scroll_into_view_if_needed(); steps = []
        c.hover(); u.p.wait_for_timeout(400); steps.append(['pointing at 5', tell(u)])
        for k in range(3): u.key('Escape'); u.p.wait_for_timeout(400); steps.append([f'Esc {k + 1}, pointer still there', tell(u)])
        if u.p.locator('#evC').count(): u.p.mouse.move(700, 250); u.p.wait_for_timeout(300); steps.append(['pointer moved off', tell(u)])
        out['Esc with the pointer left on the number'] = steps; u.css('#bUndo') if u.read(DOC) != d0 else None
        # pressed on the number and let go somewhere else
        u = window(b); opened(u, OUT / 'rooms.json'); enter(u); d0 = u.read(DOC); u.p.locator('[data-n="5"]').scroll_into_view_if_needed(); u.p.hover('[data-n="5"]'); u.p.mouse.down(); u.p.mouse.move(700, 250, steps=5); u.p.mouse.up(); u.p.wait_for_timeout(400); out['pressed, then let go off the number'] = tell(u)
        # the last opening made different, then the number down and up again
        for how in ('undo', 'number put back', 'saved and reopened, then number put back'):
            u = window(b); opened(u, OUT / 'clear.json'); enter(u, 3); u.p.check('#evOnly'); u.p.fill('[data-f=width]', "8'"); u.p.press('[data-f=width]', 'Enter'); u.p.wait_for_timeout(300); get = lambda: u.read('[window.__rg.state.rows, window.__rg.state.wins]'); w0 = get()
            u.p.uncheck('#evOnly'); u.p.locator('[data-n="3"]').scroll_into_view_if_needed(); u.css('[data-n="3"]'); u.p.wait_for_timeout(400); w1 = get(); rr = next(iter(w1[0].values()))
            if how == 'undo': u.css('#evX'); u.css('#bUndo')
            else:
                u.css('#evX')
                if how.startswith('saved'): saved(u, 'own.json'); u = window(b); opened(u, OUT / 'own.json')
                enter(u); u.p.locator('[data-n="4"]').scroll_into_view_if_needed(); u.css('[data-n="4"]')
            u.p.wait_for_timeout(400); w2 = get(); out[f'own size on the last one, 4 -> 3, {how}'] = {'own before': next(iter(w0[0].values())).get('own'), 'own kept in the row at 3': rr.get('own'), 'openings at 3': len(w1[1]), 'same as before': w2 == w0}
        # kept in the browser itself: the page loaded again without saving a file
        u = window(b); opened(u, OUT / 'rooms.json'); enter(u); u.p.locator('[data-n="5"]').scroll_into_view_if_needed(); u.css('[data-n="5"]'); u.p.wait_for_timeout(2500); a = u.read(SNAP); u.p.reload(); u.p.wait_for_function('window.__rg && window.__rg.A'); u.p.wait_for_timeout(1500); z = u.read(SNAP); out['page loaded again, no file saved'] = a == z
        (OUT / 'ways.json').write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1)); print('errors', u.errors, 'blocked', blocked); b.close()
finally: srv.terminate()
