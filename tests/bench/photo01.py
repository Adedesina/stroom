"""PHOTO-01: one complete bay of the photographic exterior benchmark, as far as today's editor goes, and the same operations on three other fronts.
From a blank drawing, real mouse and keyboard only (user.py lint). Evidence only: nothing in the app is changed. Each operation is logged with its ids and result.
  OUT=folder python tests/bench/photo01.py build ref|curtain|piers|store|segment|unequal|round
  OUT=folder python tests/bench/photo01.py edit  NAME        later edits, cancel, undo, redo, reopen, on the saved file
Sizes of the reference are ESTIMATES scaled from the picture, with a door taken as 8'-6" high. The other fronts are test data, not real buildings."""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__); act, name = argv[1], argv[2]
X, Y = 20, 60
# front length ft, storey ft, ledge slab, openings: [middle ft, width ft, crown ft, rise ft (0 flat), door (width, height) or None]
K = {'ref': (17, 28, "2'", [[8.5, 10, 25, 5, ("5'", "8'6")]]), 'store': (32, 15, "1'", [[8, 11, 11, 0, ("6'", "8'")], [24, 11, 11, 0, None]]), 'segment': (24, 18, "1'6", [[12, 16, 14, 3, ("6'", "8'")]]),
     'unequal': (45, 24, "1'6", [[6, 7, 20, 3.5, None], [19.5, 12, 20, 6, ("5'", "8'")], [37, 14, 20, 7, None]]), 'round': (30, 18, "1'6", [[15, 10, 14, 5, ("5'", "8'")]])}
K['curtain'] = K['piers'] = K['ref']; Lft, H, SLAB, OPS = K[name.split('-')[0]]; L = Lft * 2
PIECES = '''async () => { const m = await import('/src/prisms.js'), g = window.__rg, k = g.stack; return { slabs: k.slabs, roof: k.roof, levels: k.levels.map((l, i) => ({ name: l.name, elev: l.elev, clear: l.height - l.over, slab: l.slab, p: m.wallPrisms(i === k.cur ? g.A.geo : (l.geo || l.A.geo), false, l.height - l.over) })) }; }'''
GRAPH = 'JSON.stringify([window.__rg.state.walls, window.__rg.state.wins, window.__rg.state.doors, window.__rg.state.furn, window.__rg.state.rows || null])'
FIELDS = '''[...document.querySelectorAll("#insp input, #insp select, #insp button, .elev input, .elev select, .elev button, #sel input, #sel select, #sel button")].filter(i => i.offsetParent).map(i => i.tagName === 'BUTTON' ? '[' + i.innerText.trim().split('\\n')[0] + ']' : (i.closest('label')?.innerText.trim().split('\\n')[0] || i.id) + ' = ' + i.value)'''
log = []
def did(part, op, res, ids=None, why=None, **k):
    """res: works, partly, blocked, note"""
    log.append({'n': len(log) + 1, 'part': part, 'operation': op, 'result': res, 'ids': ids or [], 'why': why, **k}); print(f"{len(log):2} {res:8} {part}: {op} {ids or ''} {why or ''}"[:330], {q: v for q, v in k.items() if len(str(v)) < 160} or '', flush=True)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        def near(u, p, sc):
            for _ in range(4):
                u.zoom_to(p[0] - 360 / sc, p[1] - 310 / sc, p[0] + 360 / sc, p[1] + 310 / sc); x, y = u.scr(*p)
                if 400 < x < 1020 and 220 < y < 700: return
        def panel():
            if pg.locator('#bProj').is_visible() and not pg.locator('#lvH').is_visible(): u.css('#bProj'); pg.wait_for_timeout(250)      # the side panel starts closed since the new layout
        def field(q, v):
            if q.startswith('#lv'): panel()
            pg.fill(q, v, timeout=3000); pg.press(q, 'Enter'); pg.wait_for_timeout(200)
        def lev(i):
            free(u); level(u, i); pg.wait_for_timeout(200)
            panel()
        def line(x, y, t, k='wall', th=None, sc=9):
            """draws one wall by a click, a typed length and angle; gives its id"""
            had = set(u.state()['walls'])
            if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
            if u.read('window.__rg.ui.wallKind || "wall"') != k: u.css(f'[data-dk="{k}"]')
            if th and u.read('document.getElementById("dkT").value') != f'{th:g}': field('#dkT', f'{th:g}')
            near(u, (x, y), sc); pg.keyboard.down('Alt'); u.click(x, y); pg.keyboard.up('Alt'); u.type(t); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')
            return sorted(set(u.state()['walls']) - had)
        ft = lambda v: f"{int(v)}'{round((v - int(v)) * 12)}"
        def wall_at(x, y, want=None):
            free(u); near(u, (x, y), 12); u.click(x, y); pg.wait_for_timeout(200)
            for _ in range(5):
                s = u.read('window.__rg.ui.sel')
                if want is None or s == want: return s
                u.key('Tab'); pg.wait_for_timeout(120)
            return s
        red = lambda: u.read('window.__rg.A.checks.filter(c => c.kind === "geometry").map(c => c.msg)')
        shot = lambda t: pg.screenshot(path=str(OUT / f'{name}-{t}.png')); toast = lambda: u.toast() or ''
        def graph(): return u.read(GRAPH)
        def threed(t, up=70, zoom=0, turn=0, clean=True):
            """3D with the levels above; orbit and wheel by hand; the app's own Render button saves the clean picture"""
            free(u); pg.set_viewport_size({'width': 1900, 'height': 1200}); u.css('#b3d'); pg.wait_for_timeout(700)
            if not u.read('document.getElementById("bWhole").classList.contains("on")'): u.css('#bWhole'); pg.wait_for_timeout(700)
            pg.mouse.move(900, 640); [(pg.mouse.wheel(0, -160 if zoom > 0 else 160), pg.wait_for_timeout(100)) for _ in range(abs(zoom))]
            if up or turn: pg.mouse.move(900, 640, steps=6); pg.mouse.down(); pg.mouse.move(900 + turn, 640 - up, steps=14); pg.mouse.up()
            pg.wait_for_timeout(600); pg.screenshot(path=str(OUT / f'{name}-{t}.png'))
            if clean:
                with pg.expect_download(timeout=20000) as d: u.css('#bShot')
                d.value.save_as(OUT / f'{name}-{t}-render.png')
            u.css('#b3d'); pg.wait_for_timeout(300); pg.set_viewport_size({'width': 1440, 'height': 900}); pg.wait_for_timeout(300)
        def pick(i, x, y):
            """clicks there and Tabs through what overlaps until that one is picked; stops the run if it can't"""
            free(u); near(u, (x, y), 12); u.click(x, y); pg.wait_for_timeout(200)
            for _ in range(8):
                if u.read('window.__rg.ui.sel') == i and u.read('window.__rg.ui.selSet.size') == 1: return
                u.key('Tab'); pg.wait_for_timeout(120)
            raise RuntimeError(f'could not pick {i}, got {u.read("window.__rg.ui.sel")}')
        def pos(m): return X + m * 2
        def elev(w, at, want=None):
            i = wall_at(at[0], at[1], w); u.key('i'); pg.wait_for_timeout(600); return i
        def opening(w, y, m, wd, crown, rise, fill, door, tag, lead=0):
            """one opening drawn on that wall seen square on, then typed; its middle at m ft from the left end"""
            elev(w, (X + 1, y) if lead or base != 'round' else (X + L / 2, y)); had = set(u.state()['wins']); u.css(f'[data-sh={"arch" if rise else "rect"}]'); u.css(f'[data-fi={fill}]'); e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52
            c = e['x'] + e['width'] / 2      # drawn in the middle, its place typed after
            pg.mouse.move(c - 14, g); pg.mouse.down(); pg.mouse.move(c, g - 25, steps=4); pg.mouse.move(c + 14, g - 60, steps=5); pg.mouse.up(); pg.wait_for_timeout(300); new = sorted(set(u.state()['wins']) - had)
            if not new: did(tag, 'draw the opening', 'blocked', [w], toast()); u.css('#evX'); return None
            # its place first, by the typed distance, while it is still small: an opening that overlaps another ignores a typed distance
            place(new[0], y, m, lead, tag); u.key('i'); pg.wait_for_timeout(500)
            for q, v in (('width', ft(wd)), ('head', ft(crown)), ('sill', '0"'), ('head', ft(crown))): field(f'[data-f={q}]', v)
            if rise: field('[data-f=rise]', ft(rise))
            if door: u.css('#evDoor'); pg.wait_for_timeout(200); field('[data-f=dw]', door[0]); field('[data-f=dh]', door[1])
            elif fill == 'none' and name == 'ref': did('Entrance', 'a door in an open arch, one without glass', 'works' if pg.locator('#evDoor').count() else 'blocked', new, None if pg.locator('#evDoor').count() else 'no "Make it an entrance" there: the opening has to be glass')
            u.css('#evX'); place(new[0], y, m, lead, tag); o = u.state()['wins'][new[0]]; free(u); return o
        def place(i, y, m, lead, tag):
            """middle at m ft from the end of the bay, by "From start" or "From end", whichever side has no opening yet"""
            o = u.state()['wins'][i]; pick(i, X - 2 * lead + o['s'] + o['width'] / 2, y); wd = o['width'] / 2
            if base == 'round':      # the middle of a bowed wall is half its length along the arc, not half the chord
                w = u.state()['walls'][o['wall']]; h, g_ = math.hypot(w['x2'] - w['x1'], w['y2'] - w['y1']) / 2, abs(w['bulge']); R = (h * h + g_ * g_) / (2 * g_); m = R * math.asin(min(1, h / R)) / 2
            want = m - wd / 2 + lead; right = m > Lft / 2 + .1 and base != 'round'
            typed = Lft + 2 * lead - want - wd if right else want; off = o['s'] / 2 - want
            for _ in range(3):
                if abs(off) < .01: return
                field('#oB' if right else '#oA', f'{typed * 12:.3f}"'); off = u.state()['wins'][i]['s'] / 2 - want; typed += off if right else -off
            if abs(off) >= .01: did(tag, 'type its place along the wall', 'partly', [i], f'{off:.3f} ft off')
        def start_view():
            x, y = u.scr(X, Y); pg.mouse.move(420, 660)
            for _ in range(4): pg.mouse.wheel((x - 420) / 4 or 1, (y - 620) / 4)
        if act == 'build':
            start_view(); base = name.split('-')[0]; T = 12; yo = Y + 1 + 3      # the screen 12 in thick on Y; the thick wall 36 in, face to face with it
            u.key('w'); u.css('[data-dk="wall"]'); field('#dkT', '12'); u.click(X, Y); u.type(f"{Lft}'<0"); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape'); u.key('Escape'); front = next(iter(u.state()['walls']))
            side = line(X, Y, "20'<90", th=12) + line(X + L, Y, "20'<90", th=12) + line(X, Y - 40, f"{Lft}'<0", th=12); did('Enclosure', 'draw the wall line that will hold the glass, two sides and a back', 'works' if len(side) == 3 else 'partly', [front, *side])
            if base == 'round':
                wall_at(X + L / 2 - 6, Y, front); field('#wB', '-48'); w = u.state()['walls'][front]; did('Enclosure', 'bow the wall 4 ft in plan', 'works' if w.get('bulge') else 'blocked', [front], bulge=w.get('bulge'))
            u.css('#lvAdd'); pg.wait_for_timeout(500); lev(0); field('#lvH', f"{H}'"); lev(1); field('#lvS', SLAB); field('#lvH', "12'"); lev(0); lv_ = u.read('window.__rg.stack.levels.map(l => [l.name, l.elev, l.height, l.slab])'); did('Upper slab', f'a level on top, {H} ft up, its slab {SLAB} thick', 'works', [], levels=lv_)
            ymid = Y
            if base == 'round': bg = u.state()['walls'][front]['bulge']; ymid = Y + (abs(bg) if u.read(f'window.__rg.toScreen(0,0)') and True else 0)
            # the deep outer wall, or piers
            outer = None
            if base in ('ref', 'store', 'segment', 'unequal', 'curtain'): outer = (line(X - 1, yo, f"{Lft + 1}'<0", th=36) or [None])[0]; did('Pier', 'a wall 3 ft deep on the street side of the glass', 'works' if outer else 'blocked', [outer], u.toast() if not outer else None)
            if base == 'round':
                sel = None
                for yy in (Y + 8, Y - 8):
                    sel = wall_at(X + L / 2, yy, front)
                    if sel == front: ymid = yy; break
                for d in ("2'", "-2'"):
                    had = set(u.state()['walls']); u.key('o'); pg.wait_for_timeout(150); u.type(d); u.key('Enter'); pg.wait_for_timeout(300); new = sorted(set(u.state()['walls']) - had)
                    if new:
                        W = u.state()['walls'][new[0]]
                        if W['y1'] > Y: outer = new[0]; break
                        u.key('Meta+z'); wall_at(X + L / 2, ymid, front)
                did('Pier', 'the same curve again, 2 ft out (offset), for the deep wall', 'works' if outer else 'blocked', [outer], toast() if not outer else None)
                if outer: free(u); u.key('v'); W = u.state()['walls'][outer]; near(u, (X + L / 2, ymid + 4), 12); wall_at(X + L / 2, ymid + 4, outer); field('#wT', '36'); did('Pier', 'make that wall 3 ft deep', 'works' if u.state()['walls'][outer].get('thick') == 36 else 'blocked', [outer])
            if base == 'piers':
                S_ = sum((line(X + a, Y + 1, "3'<270", th=42) for a in (3.5, L - 3.5)), []); did('Pier', 'each pier as a wall of its own, 3\'-6" wide and 3 ft out', 'works' if len(S_) == 2 else 'partly', S_, 'they go straight up to the slab; nothing joins them at the top')
            # the glass
            y0 = ymid if base == 'round' else Y; got = []
            if base == 'curtain':
                wall_at(X + L / 2, Y, front); pg.select_option('#wKind', 'curtain'); pg.wait_for_timeout(300); w = u.state()['walls'][front]; did('Recessed glazing', 'turn the wall behind into a curtain wall', 'works' if w.get('kind') == 'curtain' else 'blocked', [front], 'a rectangle from floor to slab, not an arch: only the opening in front gives it that outline')
                field('#gTr', '102, 180'); field('#gDiv', '30'); field('#gMw', '3'); did('Framing', "posts every 2'-6\", rails at 8'-6\" and 15 ft", 'partly', [front], 'even posts only: 2\'-6", 5\', 2\'-6" as in the picture cannot be set', glass=u.state()['walls'][front].get('glass')); u.key('i'); pg.wait_for_timeout(400); did('Arched head', 'an arched outline for the framed glass', 'blocked', [front], toast())
                near(u, (X + L / 2, Y), 9); free(u); u.dbl(X + L / 2, Y); pg.wait_for_timeout(400); D = u.state()['doors']; did('Entrance', 'a door in the curtain wall', 'partly' if D else 'blocked', list(D), 'one leaf width only, and what stands over the door is solid wall, not glass' if D else toast(), door=list(D.values()), fields=u.read(FIELDS))
            else:
                made_ = {}; far = sorted(range(len(OPS)), key=lambda n: -abs(OPS[n][0] - Lft / 2))
                for n in far: made_[n] = opening(front, y0, *OPS[n][:4], 'glass', OPS[n][4], 'Recessed glazing')
                got = [made_[n] for n in range(len(OPS))]
                did('Recessed glazing', 'a glazed opening with the true outline in the wall behind', 'works' if all(got) else 'partly', [o['id'] for o in got if o], None, sizes=[[o['s'], o['width'], o['sill'], o['head'], o.get('shape')] for o in got if o])
                if any(q[4] for q in OPS): D = [o for o in got if o and o.get('door')]; did('Entrance', 'a door inside that glass, its size typed', 'works' if D else 'blocked', [o['id'] for o in D], None, door=[o['door'] for o in D])
            # the hole in the deep wall
            if outer:
                yy = y0 + 4 if base == 'round' else yo; tmp = {n: opening(outer, yy, *OPS[n][:4], 'none', None, 'Arched head', 0 if base == 'round' else .5) for n in sorted(range(len(OPS)), key=lambda n: -abs(OPS[n][0] - Lft / 2))}; out = [tmp[n] for n in range(len(OPS))]; ok = all(o and abs(o['width'] - q[1] * 2) < .02 for o, q in zip(out, OPS)); live = u.read('window.__rg.A.wins.filter(w => w.valid).map(w => w.id)')
                did('Arched head' if OPS[0][3] else 'Head', 'the same outline again, open, in the deep wall', 'works' if ok and all(o['id'] in live for o in out) else 'partly', [o['id'] for o in out if o], 'a flat wall with a hole: the edge is the same size front and back', cut=live)
                if out[0]:
                    o = out[0]; pick(o['id'], pos(OPS[0][0]), yy)
                    A_ = u.read(FIELDS); u.key('i'); pg.wait_for_timeout(500); B_ = u.read(FIELDS); shot('elevation-outer'); did('Sculpted transition', 'look for any way to make the opening larger at the street than at the glass (a splay or flare)', 'blocked', [o['id']], 'no such setting for an opening', inspector=A_, elevation=B_)
                    w0 = graph(); field('[data-f=width]', ft(OPS[0][1] + 3)) if name == 'ref' else None
                    if name == 'ref':
                        o2 = u.state()['wins'][o['id']]; did('Sculpted transition', "stand-in: only the outer arch 3 ft wider, crown kept, for a stepped reveal", 'partly', [o['id'], got[0]['id']], 'STAND-IN, not counted: a square step of 1\'-6", no surface between the two arches, and the pier becomes narrow all the way down', width=o2['width'], shape=o2.get('shape')); u.css('#evX'); free(u); threed('stand-in-step', 0, -2); u.key('Meta+z'); pg.wait_for_timeout(300); did('Sculpted transition', 'that step undone', 'works' if graph() == w0 else 'partly', [o['id']])
                    else: u.css('#evX')
                    free(u)
            did('Marks', 'geometry warnings now', 'note', [], None, marks=red())
            # what a wall itself can be
            pw_ = outer or (front if base != 'piers' else S_[0]); at = (X + 1, yo) if outer and base != 'round' else (X + 3.5, Y + 4) if base == 'piers' else (X + 2, Y)
            if base != 'round':
                wall_at(*at, pw_); did('Pier', 'look for a shape in section, a batter or a top wider than the foot', 'blocked', [pw_], 'a wall has one thickness and one height', inspector=u.read(FIELDS)); shot('wall-inspector')
            # ground
            if name in ('ref', 'store'):
                g0 = graph(); o = next((q for q in got if q and q.get('door')), None)
                if o:
                    pick(o['id'], pos(OPS[0][0]), Y); u.key('i'); pg.wait_for_timeout(500); field('[data-f=sill]', '4"'); say = pg.inner_text('#ask span') if pg.query_selector('#ask') else ''; u.css('#ask button >> nth=1') if say else None; pg.wait_for_timeout(300); still = pg.locator('[data-f=dw]').count() > 0; again = pg.locator('#evDoor').count() > 0; o2 = u.state()['wins'][o['id']]; live = [q for q in u.read('window.__rg.A.doors.map(d => [d.id, d.inside || null, d.valid])') if q[1] == o['id']]
                    did('Ground connection', 'a 4 in threshold under the entrance glass (its sill)', 'partly' if live and live[0][2] else 'blocked', [o['id']], 'an entrance has to start at the floor. Stroom asks first: ' + say, sill=o2['sill'], door_kept=o2.get('door'), doors=live, door_fields=still, door_button=again, marks=red()); shot('threshold'); u.key('Meta+z'); pg.wait_for_timeout(300); u.css('#evX') if pg.locator('#evX').count() else None; did('Ground connection', 'threshold undone', 'works' if graph() == g0 else 'partly', [o['id']])
                P_ = line(X, yo + 3.5, f"{Lft / 8:g}'<0", th=6) if outer else []; 
                if P_: wall_at(X + 1, yo + 3.5, P_[0]); field('#wH', '6'); h = u.state()['walls'][P_[0]].get('height'); did('Ground connection', 'a 6 in base in front of the pier, drawn as a low wall', 'partly', P_, f'the lowest wall is 12 in: it became {h}', marks=red()); u.key('Meta+z'); u.key('Meta+z'); pg.wait_for_timeout(300); did('Ground connection', 'base taken back', 'works' if graph() == g0 else 'partly', P_)
                did('Ground connection', 'pavement, slope or step outside the door', 'blocked', [], 'the only ground is the slab under the walls and, on a real site, a flat street at 0')
            # a post, tried as a thin wall standing in the glass
            if name == 'ref':
                g0 = graph(); P_ = line(X + L / 2 - 5, Y + .5, "0'6<270", th=3, sc=14); cut = u.read('window.__rg.A.wins.map(w => [w.id, w.valid])'); did('Framing', 'a post in the arched glass, tried as a thin wall standing at it', 'blocked', P_, 'the wall counts as standing in the opening', cut=cut, marks=red(), note=toast()); shot('post-as-wall')
                for _ in range(3):
                    if graph() == g0: break
                    u.key('Meta+z'); pg.wait_for_timeout(200)
                did('Framing', 'that post undone', 'works' if graph() == g0 else 'partly', P_)
                did('Framing', "rails at 8'-6\" and 15 ft and a frame round the arch", 'blocked', [got[0]['id'] if got and got[0] else front], 'glazed openings have no frame, posts or rails; only the door has a frame', offered=B_)
            # the ledge, its railing, planter and the wall set back
            lev(1); w1 = u.state()['walls']; did('Upper slab', 'the new level copies the outside walls below', 'note', list(w1), None, walls=len(w1))
            (free(u), u.key('Meta+a'), u.key('Delete'), pg.wait_for_timeout(300)) if base != 'round' else None; led = (yo + 3 if base != 'piers' else Y + 7) + 8
            if base != 'round':
                G = line(X, led, f"{Lft}'<0", 'guard') + line(X, led, f"{(led - Y) / 2:g}'<90", 'guard') + line(X + L, led, f"{(led - Y) / 2:g}'<90", 'guard'); did('Upper slab', 'the ledge, 4 ft past the pier, by drawing its railing', 'works', G, 'the slab follows the railing; its edge and underside are square')
                U = line(X, Y, f"{Lft}'<0", th=12) + line(X, Y, "20'<90", th=12) + line(X + L, Y, "20'<90", th=12) + line(X, Y - 40, f"{Lft}'<0", th=12); did('Upper slab', 'the upper wall set back behind the ledge', 'works' if len(U) == 4 else 'partly', U)
                P2 = line(X + 2, led - 3, f"{Lft - 2}'<0", th=6); wall_at(X + 4, led - 3, P2[0] if P2 else None); field('#wH', '18'); did('Upper slab', 'a planter edge 18 in high on the ledge, as a low wall', 'partly', P2, 'a low wall works; there is no planter, soil or planting', height=u.state()['walls'].get(P2[0], {}).get('height') if P2 else None); lev(1)
                field('#lvS', SLAB); did('Upper slab', 'look for a rounded or shaped edge or underside of the slab', 'blocked', [], 'a slab has a thickness only', panel=u.read(FIELDS)); shot('level-panel')
            did('Marks', 'geometry warnings on the ledge level', 'note', [], None, marks=red()); lev(0)
            (OUT / f'{name}.pieces.json').write_text(json.dumps(u.read(PIECES))); saved(u, f'{name}.json'); near(u, (X + L / 2, Y), 9); shot('plan'); lev(1); shot('plan-ledge'); lev(0); threed('3d', 0, -2); threed('3d-low', 42, 0); threed('3d-front', 0, 0, -150)
            if outer and base != 'round':
                elev(outer, (pos(OPS[0][0] - OPS[0][1] / 2 - .5) if name != 'store' else X + 1, yo)); shot('elevation'); u.css('#evX'); free(u)
            for i in range(2):
                lev(i); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); t_ = pg.inner_text('#ifcDlg .ifc-lists')
                with pg.expect_download(timeout=30000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{name}-L{i + 1}.ifc'); did('IFC', f'export level {i + 1}', 'works', [], None, window=t_[:900]); pg.wait_for_timeout(400); u.key('Escape') if pg.query_selector('#ifcDlg') else None
            lev(0); G0 = graph(); u2 = u; u = window(b); pg = u.p; opened(u, OUT / f'{name}.json'); did('Reopen', 'open the saved file in a new window', 'works' if graph() == G0 else 'partly', [], None, errors=u.errors + u2.errors)
        elif act == 'edit':
            opened(u, OUT / f'{name}.json'); base = name.split('-')[0]; s0 = u.state(); outer = next((o['wall'] for o in s0['wins'].values() if o.get('fill') == 'none'), None); q = OPS[0]
            glass = [o for o in s0['wins'].values() if o.get('fill') != 'none']; front = glass[0]['wall'] if glass else None; hole = min((o for o in s0['wins'].values() if o['wall'] == outer), key=lambda o: o['s'], default=None)
            ys = lambda w: u.read('(id) => { const w = window.__rg.A.geo.walls.get(id), r = w.rings.flat(); return [Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[1]))]; }', w); yw = Y + 4
            if base == 'round':
                W = s0['walls'][outer]
                for yw in (W['y1'] - W['bulge'], W['y1'] + W['bulge']):
                    try: pick(hole['id'], pos(q[0]), yw); break
                    except RuntimeError: pass
            slab = lambda: u.read('(() => { const r = window.__rg.stack.slabs[1].flat(); return [Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[1]))]; })()'); live = lambda: sorted(u.read('window.__rg.A.wins.filter(w => w.valid && window.__rg.state.wins[w.id]).map(w => w.id)'))
            H0 = [graph()]; live0 = live()
            def step(part, op, f, judge):
                f(); pg.wait_for_timeout(250); u.css('#evX') if pg.locator('#evX').count() else None; H0.append(graph()); r, why, k = judge(); did(part, op, r, [hole['id'], outer], why, **k)
            def widen(): pick(hole['id'], pos(q[0]), yw); u.key('i'); pg.wait_for_timeout(500); field('[data-f=width]', ft(q[1] + 1))
            def j1():
                a, g = u.state()['wins'][hole['id']], next((o for o in u.state()['wins'].values() if o['wall'] == front and abs(o['s'] + o['width'] / 2 - q[0] * 2) < 1.5), None); return ('partly', 'the glass behind keeps its size: the two openings do not know of each other', dict(hole_width=a['width'], glass_width=g and g['width'], cut=live() == live0))
            # tried and cancelled first: pull the crown, then Esc before letting go
            pick(hole['id'], pos(q[0]), yw); u.key('i'); pg.wait_for_timeout(500); e = pg.locator('#evC').bounding_box(); LW = u.read('(id) => { const w = window.__rg.state.walls[id]; return Math.hypot(w.x2 - w.x1, w.y2 - w.y1); }', outer); hh = u.read('window.__rg.stack.levels[0].height - window.__rg.stack.levels[0].over'); k = min((e['width'] - 150) / LW, ((e['height'] - 92) / hh) * 6); gy = e['y'] + e['height'] - 52
            for m_ in (hole['s'] + hole['width'] / 2, LW - hole['s'] - hole['width'] / 2):
                cx, cy = e['x'] + (e['width'] - LW * k) / 2 + m_ * k, gy - hole['head'] * k / 6; pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx, cy + 25, steps=6); pg.wait_for_timeout(150); mid = u.read('(i) => window.__rg.preview ? window.__rg.preview.s.wins[i].head : null', hole['id'])
                if mid is not None and abs(mid - hole['head']) > .5: break
                pg.mouse.up(); 
                if graph() != H0[0]: u.key('Meta+z')
            u.key('Escape'); pg.mouse.up(); pg.wait_for_timeout(250); did('Cancel', 'pull the crown of the outer opening down, Esc before letting go', 'works' if mid is not None and graph() == H0[0] else 'partly', [hole['id']], None, crown_while_pulling=mid, nothing_kept=graph() == H0[0]); u.css('#evX')
            step('Later edit', 'the outer opening 1 ft wider', widen, j1)
            def along(): pick(hole['id'], pos(q[0]), yw); v = pg.input_value('#oA'); field('#oA', ft(hole['s'] / 2 + 1) if base != 'round' else v)
            if base != 'round': step('Later edit', 'the pier beside it 1 ft wider (the opening moved along)', along, lambda: ('partly', 'moves by the opening, as a pier is only what is left of the wall; the glass stays', dict(at=u.state()['wins'][hole['id']]['s'], was=hole['s'])))
            def out1(): wall_at(X, yw, outer); u.key('ArrowDown'); u.key('ArrowDown')
            if base != 'round':
                b0 = u.state()['walls'][outer]['y1']; step('Later edit', 'the deep wall 1 ft further out', out1, lambda: ('partly' if u.state()['walls'][outer]['y1'] != b0 else 'blocked', 'its hole moves with it; the glass and the ledge above stay, and a 1 ft gap opens behind it' if u.state()['walls'][outer]['y1'] != b0 else toast(), dict(y=[b0, u.state()['walls'][outer]['y1']], slab=slab())))
            end = graph(); n = len([1 for a, b_ in zip(H0, H0[1:]) if a != b_]); k_ = 0
            while graph() != H0[0] and k_ < 12: u.key('Meta+z'); pg.wait_for_timeout(150); k_ += 1
            did('Undo', 'back to the start', 'works' if graph() == H0[0] else 'partly', [], None, steps=k_)
            for _ in range(k_): u.key('Meta+Shift+z'); pg.wait_for_timeout(150)
            did('Redo', 'forward to the end', 'works' if graph() == end else 'partly', [], None, steps=k_)
            a = graph(); hw = u.state()['wins'][hole['id']]; free(u); field('#lvH', f"{H + 2}'"); pg.wait_for_timeout(300); top = u.read('window.__rg.stack.levels.map(l => [l.elev, l.height - l.over])'); u.key('Meta+z'); pg.wait_for_timeout(300); back_ = u.read('window.__rg.stack.levels[0].height') == H * 12
            did('Later edit', 'the storey 2 ft higher', 'partly', [], 'walls and ledge follow; the crown stays where it was typed' + ('' if back_ else '; and undo does not bring the storey height back'), levels=top, crown=hw['head'], undo_restores_height=back_)
            while graph() != a and not u.read('0'):
                u.key('Meta+Shift+z'); pg.wait_for_timeout(200)
                if graph() == a: break
                break
            if not back_: free(u); field('#lvH', f"{H}'")
            if len(levels(u)) > 1 and base != 'round':
                lev(1); G = [w for w in u.state()['walls'].values() if w.get('kind') == 'guard' and w['y1'] == w['y2']]
                if G: g = max(G, key=lambda w: w['y1']); s1 = slab(); wall_at(X + 5, g['y1'], g['id']); u.key('ArrowDown'); u.key('ArrowDown'); pg.wait_for_timeout(300); s2 = slab(); did('Later edit', 'the ledge 1 ft deeper, by moving its railing', 'works' if s2[1] - s1[1] > 1.9 else 'partly', [g['id']], 'the slab follows, with the railings at its two ends', slab=[s1, s2]); shot('edited-ledge')
                lev(0)
            # kept, reopened, edited once more there
            saved(u, f'{name}-edited.json'); g1 = graph(); lev(0); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg')
            with pg.expect_download(timeout=30000) as d: u.css('#ifcGo')
            d.value.save_as(OUT / f'{name}-edited-L1.ifc'); shot('edited'); u = window(b); pg = u.p; opened(u, OUT / f'{name}-edited.json'); ok = graph() == g1; h1 = u.state()['wins'][hole['id']]; pick(hole['id'], X + (h1['s'] + h1['width'] / 2) - (0 if base == 'round' else 1), yw if base == 'round' else sum(ys(outer)) / 2); u.key('i'); pg.wait_for_timeout(500); field('[data-f=width]', ft(q[1])); done_ = abs(u.state()['wins'][hole['id']]['width'] - q[1] * 2) < .01; u.css('#evX'); u.key('Meta+z'); pg.wait_for_timeout(250); did('Reopen', 'open the edited file, change it once more, undo', 'works' if ok and done_ and graph() == g1 else 'partly', [hole['id']], None, same=ok, edit=done_, undo=graph() == g1, errors=u.errors)
        (OUT / f'{name}.{act}.json').write_text(json.dumps(log, indent=1)); print(name, act, 'done', u.errors); b.close()
finally: srv.terminate()
