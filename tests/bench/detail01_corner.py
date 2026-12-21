"""DETAIL-01: one street corner bay, as far as today's tools go. From a blank drawing, real mouse and keyboard only (user.py lint). Evidence only.
  OUT=folder python tests/bench/detail01_corner.py deep|arcade
    deep     one very thick wall per street: the glass stands in the middle of its depth
    arcade   a thick wall with open arches on the street, and a curtain wall (posts and rails) behind it
Sediment's sizes: 13'-6" bays, arches 10'-4" wide and 29' high, storeys 17' and 15'. The ledge stands 4 ft out: a stand-in, the owner has not chosen it."""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
FIELDS = '[...document.querySelectorAll("input, select")].filter(i => i.offsetParent && i.id && i.previousSibling?.nodeType === 3).map(i => i.previousSibling.textContent.trim() + " = " + i.value)'
# every solid piece the app draws, level by level, with the id of the object it belongs to (read only)
PIECES = '''async () => { const m = await import('/src/prisms.js'), g = window.__rg, k = g.stack; return { slabs: k.slabs, roof: k.roof, levels: k.levels.map((l, i) => ({ name: l.name, elev: l.elev, clear: l.height - l.over, slab: l.slab, p: m.wallPrisms(i === k.cur ? g.A.geo : (l.geo || l.A.geo), false, l.height - l.over) })) }; }'''
X, Y, R = 20, 60, {}; way = argv[1]; T = 48 if way == 'deep' else 24; log = []
def did(what, v=None): log.append([what, v]); print('-', what, json.dumps(v)[:300] if v is not None else '', flush=True)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        def near(u, p, sc):      # by wheel and scroll, from any view, a blank drawing's too
            for _ in range(4):
                u.zoom_to(p[0] - 360 / sc, p[1] - 310 / sc, p[0] + 360 / sc, p[1] + 310 / sc); x, y = u.scr(*p)
                if 400 < x < 1020 and 220 < y < 700: return
        def field(q, v): pg.fill(q, v); pg.press(q, 'Enter'); pg.wait_for_timeout(200)
        def lev(i): free(u); u.css(f'[data-level="{levels(u)[i]}"]'); pg.wait_for_timeout(300)
        def line(x, y, t, k='wall', th=None):
            if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
            if u.read('window.__rg.ui.wallKind || "wall"') != k: u.css(f'[data-dk="{k}"]')
            if th and u.read('document.getElementById("dkT").value') != f'{th:g}': field('#dkT', f'{th:g}')
            near(u, (x, y), 9); u.click(x, y); u.type(t); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')
        def wall_at(x, y): free(u); near(u, (x, y), 9); u.click(x, y); pg.wait_for_timeout(200); return u.read('window.__rg.ui.sel')
        red = lambda: u.read('window.__rg.A.checks.filter(c => c.kind === "geometry").map(c => c.msg)')
        shot = lambda t: pg.screenshot(path=str(OUT / f'{way}-{t}.png'))
        x, y = u.scr(X, Y); pg.mouse.move(420, 660)      # the "Start on a real site" card covers the middle of a blank page: scroll from beside it
        for _ in range(4): pg.mouse.wheel((x - 420) / 4 or 1, (y - 620) / 4)
        u.key('w'); u.css('[data-dk="wall"]'); field('#dkT', f'{T}'); u.click(X, Y); u.type("18'<0"); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape'); u.key('Escape')
        line(X, Y, "18'<90", th=T); line(X + 36, Y, "18'<90", th=12); line(X, Y - 36, "18'<0", th=12); did('four walls drawn', len(u.state()['walls']))
        wall_at(X + 20, Y); rs = u.read('(window.__rg.ui.rounds || []).map(r => r.at)'); did('round handles offered', rs)
        c = min(rs, key=lambda p: math.dist(p, (X, Y))) if rs else None
        if c:
            u.move(*c); pg.mouse.down(); q = u.scr(c[0] + 5, c[1] - 5); pg.mouse.move(*q, steps=8); pg.mouse.up(); pg.wait_for_timeout(300); did('corner rounded', {'walls': len(u.state()['walls']), 'radius_field': pg.input_value('#wR') if pg.locator('#wR').count() else None})
            if pg.locator('#wR').count(): field('#wR', "3'"); did('radius typed', pg.input_value('#wR'))
        free(u); u.css('#lvAdd'); pg.wait_for_timeout(600); did('Level 2 added', {'walls': len(u.state()['walls'])}); lev(0); field('#lvH', "17'"); lev(1); field('#lvH', "15'"); did('heights', u.read('window.__rg.stack.levels.map(l => [l.name, l.elev, l.height])')); lev(0)
        def arch(x, y, door):
            i = wall_at(x, y); u.key('i'); pg.wait_for_timeout(700); u.css('[data-sh=arch]'); u.css('[data-fi=glass]' if way == 'deep' else '[data-fi=none]'); e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; m = e['x'] + e['width'] / 2
            pg.mouse.move(m - 30, g); pg.mouse.down(); pg.mouse.move(m, g - 40, steps=5); pg.mouse.move(m + 30, g - 80, steps=5); pg.mouse.up(); pg.wait_for_timeout(300)
            for k, v in (('width', "10'4"), ('head', "29'"), ('sill', '0"')): field(f'[data-f={k}]', v)
            if pg.locator('#evUp').count() and pg.locator('#evUp').is_visible(): pass
            field('[data-f=head]', "29'"); u.css('#evSemi'); pg.wait_for_timeout(200); field('#oB' if y == Y else '#oA', "1'7") if pg.locator('#oA').count() else None
            if door and pg.locator('#evDoor').count(): u.css('#evDoor'); pg.wait_for_timeout(200); field('[data-f=dw]', "8'"); field('[data-f=dh]', "16'")
            o = next(o for o in u.state()['wins'].values() if o['wall'] == i); shot(f'elev-{"high" if y == Y else "poplar"}'); did('arch', {k: o.get(k) for k in ('id', 's', 'width', 'sill', 'head', 'shape', 'fill', 'door')}); did('entrance button offered', bool(pg.locator('#evDoor, #evNoDoor').count())); u.css('#evX'); free(u)
        arch(X + 22, Y, True); arch(X, Y - 22, False); did('geometry marks', red())
        if way == 'arcade':      # posts and rails 4 ft behind the street face, on each level
            for i in (0, 1):
                lev(i); line(X + 8, Y - 8, "14'<0", 'curtain', 6); line(X + 8, Y - 8, "14'<90", 'curtain', 6); w = wall_at(X + 20, Y - 8); did(f'curtain wall on Level {i + 1}', {k: u.state()['walls'].get(w, {}).get(k) for k in ('kind', 'thick', 'height', 'glass')}); did('every field a wall has', u.read(FIELDS)); f1 = u.read('window.__rg.stack.levels.map(l => l.height - l.over)')[i]; field('#gTr', f'{f1 - 2}'); field('#gDiv', '42'); did('rails at', u.state()['walls'][w].get('glass'))
                if i == 0:
                    near(u, (X + 21, Y - 8), 9); u.dbl(X + 21, Y - 8); pg.wait_for_timeout(400); did('door in the curtain wall', list(u.state()['doors'].values())); did('its fields', u.read(FIELDS)); shot('curtain-door')
            shot('curtain-inspector'); did('geometry marks', red())
        # the ledge: a level on top with only a low railing, 4 ft out, its corner round
        u.css('#lvAdd'); pg.wait_for_timeout(500); free(u); u.key('Meta+a'); u.key('Delete'); pg.wait_for_timeout(300); o = T / 12 + 8
        line(X, Y + o, "18'<0", 'guard'); line(X + 36, Y + o, f"{(36 + o) / 2:g}'<90", 'guard'); line(X + 36, Y - 36, f"{(36 + o) / 2:g}'<180", 'guard'); line(X - o, Y - 36, "18'<270", 'guard'); u.key('c'); near(u, (X, Y), 12); q = o * math.sqrt(.5)
        if u.read('window.__rg.ui.wallKind') != 'guard': u.css('[data-dk="guard"]')
        u.click(X - o, Y); pg.wait_for_timeout(500); pg.keyboard.down('Alt'); u.click(X - q, Y + q); pg.keyboard.up('Alt'); pg.wait_for_timeout(500); u.click(X, Y + o); u.key('Enter'); u.key('Escape'); did('ledge', len(u.state()['walls'])); free(u); lev(0)
        lev(0); (OUT / f'{way}.pieces.json').write_text(json.dumps(u.read(PIECES))); saved(u, f'{way}.json'); near(u, (X + 12, Y - 10), 9); shot('plan-L1'); lev(1); shot('plan-L2'); lev(0); u.css('#b3d'); pg.wait_for_timeout(1200); u.css('#bWhole'); pg.wait_for_timeout(1500); shot('3d')
        pg.mouse.move(690, 480); [(pg.mouse.wheel(0, 160), pg.wait_for_timeout(150)) for _ in range(3)]; pg.mouse.move(690, 560, steps=8); pg.mouse.down(); pg.mouse.move(690, 510, steps=24); pg.mouse.up(); pg.wait_for_timeout(900); shot('3d-street'); u.css('#b3d'); pg.wait_for_timeout(400)
        S1 = u.read('JSON.stringify(window.__rg.project)')
        for i in range(len(levels(u))):
            lev(i); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); did(f'IFC window L{i + 1}', pg.inner_text('.ifc-lists')[:900])
            try:
                with pg.expect_download(timeout=30000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{way}-L{i + 1}.ifc')
            except Exception as e: did('IFC not saved', str(e)[:120])
            pg.wait_for_timeout(500); u.key('Escape') if pg.query_selector('#ifcDlg') else None
        u = window(b); pg = u.p; opened(u, OUT / f'{way}.json'); did('reopened', {'levels': len(levels(u)), 'openings': [[o['id'], o['head'], bool(o.get('door')), o.get('fill')] for o in u.state()['wins'].values()], 'marks': red(), 'errors': u.errors}); (OUT / f'{way}.log.json').write_text(json.dumps(log, indent=1)); b.close()
finally: srv.terminate()
