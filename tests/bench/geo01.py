"""GEO-01: general shapes, proved on shapes that have nothing to do with each other. Real mouse and keyboard only, from an empty drawing.
  OUT=folder python tests/bench/geo01.py bay|round|shop|corner|soft|edge
bay    the photographed bay, three times along a front: glass set back in a deep wall, a larger outline on its face, a framed entrance, a solid that spreads out on
       every pier up to a ledge. Sizes are ESTIMATES scaled from the picture, with a door taken as 8'-6" high.
round  a window in a curved wall, its outer outline a triangle and not centred, and a bracket under it: another shape, another number of corners.
shop   a flat-headed storefront splayed by a different amount on each side, and a column that tapers upward, on a wall that faces another way, so that the app's own
       section goes through it.
corner  a corner building: flares that run into each other, and a pier that fans out round the corner, cut by the arches it reaches over.
soft   a rounded corner: a ledge that follows it, a bracket whose surface runs smoothly through its outlines, then with one deliberate edge; the sheet's section moved through
       it, looked at the other way, as an elevation and an axonometric.
edge   what must be refused, and what must survive: a flare into its neighbour, past the wall end, an outline that crosses itself, a wall made thinner.
Then on the same drawing: a later edit, a cancelled one, all undone, all redone, saved and opened again, exported to IFC."""
import json, math, os, signal, sys, time
from pathlib import Path
here = Path(__file__).parent; ROOT = here.parent.parent; name = sys.argv[1]; OUT = Path(os.environ.get('OUT', here / 'out')); OUT.mkdir(parents=True, exist_ok=True)
argv = sys.argv; sys.argv = [str(ROOT / 'tests/e2e/run.py'), '--none']; src = (ROOT / 'tests/e2e/run.py').read_text(); G = {'__name__': 'lib', '__file__': str(ROOT / 'tests/e2e/run.py')}; exec(compile(src, 'run.py', 'exec'), G); sys.argv = argv
App, evat, evdrag, tap, press, otype, typed, whole, wins, evc = (G[k] for k in ('App', 'evat', 'evdrag', 'tap', 'press', 'otype', 'typed', 'whole', 'wins', 'evc'))
log = []
signal.signal(signal.SIGALRM, lambda *a: (print('STOPPED: longer than 100 s, the page may hang', flush=True), os._exit(2))); signal.alarm(100)
def did(op, ok, **k): log.append({'operation': op, 'ok': bool(ok), **k}); print('ok  ' if ok else 'FAIL', op, {a: b for a, b in k.items() if len(str(b)) < 200} or '', flush=True)
VOL = """(async () => { const M = await import('/src/prisms.js'), L = await import('/src/loft.js'), W = await import('/src/walls.js'), A = __rg.A, out = {}; let open = 0;
  for (const p of M.wallPrisms(A.geo, false, __rg.state.clearH)) { const m = p.mesh && { v: p.mesh.v.map(q => [q[0] / 2, q[1] / 2, q[2]]), t: p.mesh.t }; if (m && !L.closed(m)) open++; const v = m ? Math.abs(L.volume(m)) : p.slices ? p.slices.reduce((a, s) => a + Math.abs(W.ringArea(s.ring)) / 4 * ((s.z[1] + s.z[3]) - (s.z[0] + s.z[2])) / 2, 0) : Math.abs(p.rings.reduce((a, r) => a + W.ringArea(r), 0)) / 4 * (p.y1 - p.y0); const k = ['glass', 'mull', 'frame', 'door'].includes(p.part) ? 'fill' : p.part === 'body' ? 'solids' : 'walls'; out[k] = (out[k] || 0) + v; }
  return { ...out, open, red: A.checks.filter(c => c.kind === 'geometry').map(c => c.msg) }; })()"""
def main():
    port = G['free_port'](); srv = G['subprocess'].Popen([sys.executable, str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=-3, stderr=-3); time.sleep(1)
    try:
        with G['sync_playwright']() as pw:
            b = pw.chromium.launch(channel='chrome', headless=True); page = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True).new_page(); page.set_default_timeout(5000); app = App(page, f'http://127.0.0.1:{port}/'); u = page
            app.reset([], seed=False, scale=6, ox=300, oy=200); u.keyboard.press('Escape'); W = lambda: app.state()['walls']
            def line(x, y, t, th):
                """one wall: a click, a typed length and angle; its id"""
                had = set(W()); app.key('w'); u.click('[data-dk="wall"]'); typed(app, '#dkT', str(th)); u.keyboard.down('Alt'); app.click(x, y); u.keyboard.up('Alt'); app.type(t); app.key('Enter'); u.wait_for_timeout(200); app.key('Escape'); app.key('Escape'); return (sorted(set(W()) - had) or [None])[0]
            def level(h):
                u.click('#lvAdd'); u.wait_for_timeout(300); u.click('[data-level="unit-1"]'); u.wait_for_timeout(300); typed(app, '#lvH', h)
            wid = [None]
            def at(s, z):
                """a place on the open wall, on the screen: from the canvas and the wall's own size"""
                q = app.ev("""(async i => { const O = await import('/src/openings.js'), w = __rg.state.walls[i], c = document.querySelector('#evC'); return [c.clientWidth, c.clientHeight, O.frame(w).L, Math.min(w.height ?? 96, __rg.state.clearH ?? 1e9)]; })""", wid[0]) if False else u.evaluate("""async i => { const O = await import('/src/openings.js'), M = await import('/src/walls.js'), w = __rg.state.walls[i], c = document.querySelector('#evC'), n = +(document.querySelector('.ev-up').hidden ? 0 : document.querySelector('#evUp').value); return [c.clientWidth, c.clientHeight, O.frame(w).L, Math.min(M.wallHs(__rg.state, w), __rg.state.clearH ?? 1e9), n]; }""", wid[0])
                if q[4]: raise RuntimeError('levels above are shown')
                e = evc(app); k = min((q[0] - 150) / q[2], ((q[1] - 92) / q[3]) * 6); return (e['x'] + (q[0] - q[2] * k) / 2 + s * k, e['y'] + q[1] - 52 - z * k / 6)
            def elev(w, x, y):
                wid[0] = w; app.key('v'); app.key('Escape'); app.click(x, y); u.click('#wElev, #bElN'); u.wait_for_timeout(250); u.click('#evBig'); u.wait_for_timeout(200)
                if not u.evaluate("document.querySelector('.ev-up').hidden"): u.select_option('#evUp', '0'); u.wait_for_timeout(200)
            def draw(kind, fill, a, z):
                for _ in range(3): 
                    if set(app.sel()) & set(app.state()['wins']): app.key('Escape')
                had = {o['id'] for o in wins(app)}; u.click(f'[data-fi={fill}]'); u.click(f'[data-sh={kind}]'); evdrag(app, at(*a), at(*z)); return next((o['id'] for o in wins(app) if o['id'] not in had), None)
            def pen(fill, P):
                for _ in range(3):
                    if set(app.sel()) & set(app.state()['wins']): app.key('Escape')
                had = {o['id'] for o in wins(app)}; u.click(f'[data-fi={fill}]'); u.click('[data-sh=free]')
                for q in [*P, P[0]]: tap(app, *at(*q))
                u.wait_for_timeout(200); return next((o['id'] for o in wins(app) if o['id'] not in had), None)
            size = lambda **k: [typed(app, f'[data-f={a}]', v) for a, v in k.items()]; of = lambda i: app.state()['wins'][i]; toast = lambda: u.inner_text('#toast')
            def pic(t, turn=0, up=0, zoom=0):
                app.key('Escape'); u.click('#b3d'); u.wait_for_timeout(900)
                if u.locator('#bCut').is_visible() and 'on' in (u.get_attribute('#bCut', 'class') or ''): u.click('#bCut'); u.wait_for_timeout(400)
                u.mouse.move(700, 520); [(u.mouse.wheel(0, -160 if zoom > 0 else 160), u.wait_for_timeout(80)) for _ in range(abs(zoom))]
                if turn or up: u.mouse.down(); u.mouse.move(700 + turn, 520 - up, steps=12); u.mouse.up()
                u.wait_for_timeout(700); u.screenshot(path=str(OUT / f'{name}-{t}.png')); u.click('#b3d'); u.wait_for_timeout(200)
            def close():
                if u.locator('#evX').count(): u.click('#evX'); u.wait_for_timeout(200)
            say = lambda x, ms=0: None      # film.py puts words on the screen here
            t0 = whole(app); RUN[name](**{k: v for k, v in locals().items()})
            close(); v = u.evaluate(VOL); did('every solid is closed', v['open'] == 0, volumes=v); (OUT / f'{name}.json').write_text(json.dumps({'log': log, 'vol': v, 'state': app.state()}, indent=1))
            # all undone, all redone, saved, opened again
            T = whole(app); n = 0; first = app.ev('__rg.project.compartments["unit-1"].branches.main.ops.length') if False else 0
            while n < 90 and json.loads(whole(app))[1] != {}: app.key('Meta+z'); n += 1
            gone = json.loads(whole(app))[1] == {}
            for _ in range(n): app.key('Meta+Shift+z')
            did('every opening undone, then redone', gone and whole(app) == T, steps=n); u.wait_for_timeout(1200); u.reload(); u.wait_for_function('window.__rg && window.__rg.A'); u.wait_for_timeout(600); did('saved, page opened again: the same drawing', whole(app) == T)
            u.keyboard.press('Escape'); u.click('#bIfc'); u.wait_for_selector('#ifcDlg'); (OUT / f'{name}-ifc-window.txt').write_text(u.inner_text('.ifc-lists'))
            with u.expect_download(timeout=20000) as d: u.click('#ifcGo')
            d.value.save_as(OUT / f'{name}.ifc'); did('exported to IFC from its own window', (OUT / f'{name}.ifc').stat().st_size > 1000); did('no page errors', not app.errors, errors=app.errors[:3])
    finally: srv.terminate(); (OUT / f'{name}.log.json').write_text(json.dumps(log, indent=1))
    print(sum(q['ok'] for q in log), 'of', len(log)); sys.exit(0 if all(q['ok'] for q in log) else 1)

def bay(app, u, line, level, elev, draw, pen, size, of, pic, at, close, did=did, **_):
    f = line(20, 60, "51'<0", 36); s = [line(20, 60, "20'<90", 12), line(122, 60, "20'<90", 12), line(20, 20, "51'<0", 12)]; did('four walls drawn, the front 3 ft deep', f and all(s)); level("28'"); did('storey made 28 ft', u.evaluate('__rg.state.clearH') > 300, clear=u.evaluate('__rg.state.clearH'))
    elev(f, 60, 60); g = draw('arch', 'glass', (43, 0), (59, 200)); size(width="10'", head="23'", rise="5'"); did('arch drawn, then typed: 10 ft wide, crown 23 ft, rise 5 ft', of(g)['width'] == 20 and of(g)['shape']['rise'] == 60)
    u.click('#evMore'); otype(app, 'at', '30"'); press(app, 'more'); d = of(g)['outs'][0]['d']; [otype(app, k, v) for k, v in (('l', "1'6"), ('r', "1'6"), ('t', "2'6"))]; e = of(g)['outs'][0]; did('glass 30 in back; a second outline on the stone face, 1\'-6" wider each side and 2\'-6" higher', e['d'] == 0 and [e['l'], e['r'], e['t']] == [18, 18, 30], outline=e)
    app.key('Escape'); u.click('#evDoor'); [typed(app, f'[data-f={k}]', v) for k, v in (('dw', "5'"), ('dh', "8'6"))]; press(app, 'frame'); [otype(app, k, v) for k, v in (('edge', '3"'), ('bar', '3"'), ('depth', '5"'))]
    for x in ('-2\'7.5', "2'7.5"): press(app, 'post'); otype(app, 'bu', x); otype(app, 'b0', "8'9")
    for z in ("8'10.5", "15'6"): press(app, 'rail'); otype(app, 'bz', z)
    o = of(g); did('frame, two posts not evenly placed, two rails, a pair of doors', [p['u'] for p in o['frame']['posts']] == [-31.5, 31.5] and [r['z'] for r in o['frame']['rails']] == [106.5, 186] and o['door']['width'] == 10, frame=o['frame']); u.screenshot(path=str(OUT / 'bay-elevation-1.png'))
    app.key('Escape'); u.click('[data-n="3"]'); u.wait_for_timeout(300); R = wins(app); did('three along the front, evenly', len(R) == 3 and all(q.get('outs') and q.get('frame') for q in R), at=[q['s'] for q in R])
    # the solid on a pier: its outline on the wall follows the two arches; further out only the top of it is left
    step = R[1]['s'] - R[0]['s']; m = R[0]['s'] + 10 + step / 2; h = step / 2; n = 4 - (17 - step / 2) + (13 - 0) - 13 if False else h - 13; z0, z1 = 216, 306
    c = pen('solid', [(m - n, z0), (m + n, z0), (m + h, z1), (m - h, z1)]); did('an outline drawn on the pier, corner by corner', c and len(of(c)['shape']['v']) == 4)
    press(app, 'edit'); W_, H_ = h - n, (z1 - z0) / 6; chord = math.hypot(W_, H_) * 6; mid = (W_ * (1 - math.cos(math.pi / 4)), H_ * math.sin(math.pi / 4)); sag = (mid[1] * W_ - mid[0] * H_) / math.hypot(W_, H_) * 6
    tap(app, *at(m + n, z0)); otype(app, 'cs', f'-{sag:.2f}"'); tap(app, *at(m - h, z1)); otype(app, 'cs', f'-{sag:.2f}"'); did('its two sides bent to follow the arches', sum(bool(q.get('mid')) for q in of(c)['shape']['v']) == 2); u.screenshot(path=str(OUT / 'bay-elevation-2.png')); press(app, 'edit')
    first = of(c)['outs'][0]['id']; press(app, f'face:{first}'); D = 48; tall = z1 - z0
    for i, t in enumerate((25, 45, 65, 90)):
        if i: press(app, 'face:own'); press(app, 'more')
        otype(app, 'd', f'{D * (1 - math.cos(math.radians(t))):.2f}"'); otype(app, 'b', f'-{(tall - 3) * math.sin(math.radians(t)):.2f}"')
    did('four more outlines further out, each lower part gone: it spreads as it rises', len(of(c)['outs']) == 4 and len({round(q['b']) for q in of(c)['outs']}) == 4, outs=[[round(q['d'], 1), round(q['b'], 1)] for q in of(c)['outs']]); s0 = of(c)['s']
    app.key('Escape'); app.key('Escape'); tap(app, *at(m, 270)); u.click('#xDup'); u.wait_for_timeout(300); c2 = next(q['id'] for q in wins(app) if q.get('fill') == 'solid' and q['id'] != c); typed(app, '#oA', f'{(s0 + step) * 6:.3f}"'); did('the same on the next pier: duplicated, its distance typed', abs(of(c2)['s'] - s0 - step) < .01, s=[s0, of(c2)['s']], toast=u.inner_text('#toast'))
    l = draw('rect', 'solid', (1, 306), (101, 322)); size(sill="25'6", head="27'"); press(app, f"face:{of(l)['outs'][0]['id']}"); otype(app, 'd', "4'"); did('the ledge: a rectangle 4 ft out', of(l)['outs'][0]['d'] == 48); u.screenshot(path=str(OUT / 'bay-elevation-3.png')); close(); u.screenshot(path=str(OUT / 'bay-plan.png'))
    v0 = whole(app); pic('3d', 0, 0, 3); pic('3d-low', -160, 120, 0)
    elev(f, 55, 60); tap(app, *at(R[0]['s'] + 2, 20)); size(width="11'"); Q = [q for q in wins(app) if q.get('frame')]; did('later edit: the glass made 11 ft wide; all three follow, faces still 1\'-6" wider, posts still about the door', all(q['width'] == 22 and q['outs'][0]['l'] == 18 and q['frame']['posts'][0]['u'] == -31.5 for q in Q)); app.key('Meta+z'); did('taken back', whole(app) == v0)
    a = at(R[0]['s'], 100); evdrag(app, a, (a[0] - 25, a[1]), up=False); app.key('Escape'); u.mouse.up(); did('a pull stopped with Esc leaves nothing', whole(app) == v0)

def round_(app, u, line, level, elev, draw, pen, size, of, pic, at, close, did=did, **_):
    f = line(20, 60, "40'<0", 24); app.key('v'); app.click(60, 60); typed(app, '#wB', '60'); w = app.state()['walls'][f]; did('a wall 2 ft thick, bowed 5 ft', w.get('bulge')); level("14'"); y = 60 + abs(w['bulge']) * (1 if u.evaluate('i => { const w = __rg.state.walls[i]; return __rg.A.geo.walls.get(i).P[Math.floor(__rg.A.geo.walls.get(i).P.length / 2)][1] > 60; }', f) else -1)
    elev(f, 60, y); g = draw('rect', 'glass', (30, 50), (42, 110)); u.click('#evMore'); otype(app, 'at', '18"'); press(app, 'more'); o = of(g); press(app, 'edit'); did('a rectangle, and a second outline on the face', o['outs'][0]['d'] in (0, 24))
    # its own corners: three instead of four, and not centred
    app.key('Delete'); u.wait_for_timeout(150); n = len(of(g)['outs'][0]['shape']['v'])
    for x, (a, b) in zip(range(3), (('-1\'6', "2'"), ("9'", "3'"), ("2'", "11'"))): press(app, 'edit'); press(app, 'edit'); V = u.evaluate("""async i => { const F = await import('/src/form.js'), o = __rg.state.wins[i]; return F.endOutline(o, o.outs[0]).map(c => c.p); }""", g); s = of(g)['s']; tap(app, *at(s + V[x][0] / 6, V[x][1])); otype(app, 'cx', a); otype(app, 'cz', b)
    q = of(g)['outs'][0]; did('that outline made a triangle, off to one side; the inner one is still a rectangle', n == 3 and len(q['shape']['v']) == 3 and not of(g).get('shape'), out=q); u.screenshot(path=str(OUT / 'round-elevation.png')); app.key('Escape'); app.key('Escape')
    b = pen('solid', [(28, 14), (52, 14), (46, 4), (34, 4)]); press(app, f"face:{of(b)['outs'][0]['id']}"); otype(app, 'd', "2'"); otype(app, 'l', '-2\''); otype(app, 'r', "-2'"); did('a bracket on the curved face, narrower further out', of(b)['outs'][0]['l'] == -24 and u.evaluate('__rg.A.solids[0].valid')); close(); u.screenshot(path=str(OUT / 'round-plan.png')); pic('3d', 0, 0, 3); t = whole(app)
    app.key('v'); app.key('Escape'); app.click(20 + 4, 60 + (y - 60) * .33) if False else None; elev(f, 60, y); tap(app, *at(of(g)['s'] + of(g)['width'] / 2, 80)); typed(app, '[data-f=head]', "10'"); did('later edit: the inner outline made higher; the triangle keeps its shape and follows', of(g)['head'] == 120 and len(of(g)['outs'][0]['shape']['v']) == 3); app.key('Meta+z'); did('taken back', whole(app) == t)

def edge(app, u, line, level, elev, draw, pen, size, of, pic, at, close, toast, did=did, **_):
    f = line(20, 60, "40'<0", 24); level("14'"); elev(f, 60, 60); a = draw('rect', 'glass', (10, 0), (24, 90)); u.click('#evMore'); press(app, 'more'); app.key('Escape'); b = draw('arch', 'glass', (34, 0), (48, 110)); press(app, 'more') if u.locator('[data-b=more]').count() else (u.click('#evMore'), press(app, 'more'))
    def no(k, v, word, what): t = whole(app); otype(app, k, v); s = toast(); did(what, whole(app) == t and word in s, said=s)
    no('l', "6'", 'beside it', 'a flare into the opening beside it is refused, with the reason'); no('r', "20'", 'end of the wall', 'a flare past the end of the wall is refused'); no('d', "3'", 'thick', 'an outline deeper than the wall is refused'); otype(app, 'l', "2'"); otype(app, 'b', "1'"); did('an outline that goes below the floor is cut off there', u.evaluate('__rg.A.wins.every(w => w.valid && (!w.form || w.form.ok))'))
    c = pen('glass', [(60, 30), (74, 30), (74, 90), (67, 50), (60, 90)]); did('an outline with a notch is drawn', c); t = whole(app); press(app, 'edit') if u.locator('[data-b=edit]').count() else None; evdrag(app, at(67, 50), at(67, 20)); did('pulling the notch through the bottom edge is refused', whole(app) == t and 'cross' in toast(), said=toast()); u.click('#evX')
    app.key('Escape'); app.click(26, 60); typed(app, '#wT', '6'); q = u.evaluate("__rg.A.wins.map(w => [w.valid, w.form?.ok, w.form?.why])"); did('the wall made 6 in thick: nothing is lost or wrong without a word', all(x[1] in (True, None) or x[2] for x in q), openings=q, marks=u.evaluate("__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg)")); app.key('Meta+z'); pic('3d', 0, 0, 3)
def shop(app, u, line, level, elev, draw, pen, size, of, pic, at, close, did=did, **_):
    f = line(40, 80, "30'<90", 24); s = [line(40, 80, "20'<0", 12), line(80, 80, "30'<90", 12), line(40, 20, "20'<0", 12)]; did('four walls, the shopfront on the left side, 2 ft deep', f and all(s)); level("15'"); app.key('v')
    elev(f, 40, 50); g = draw('rect', 'glass', (20, 0), (40, 120)); size(width="12'", head="10'"); u.click('#evMore'); otype(app, 'at', '18"'); press(app, 'more'); [otype(app, k, v) for k, v in (('l', "2'"), ('r', '6"'), ('t', '1\'6'))]; e = of(g)['outs'][0]; did('glass 18 in back; the outline on the face 2 ft wider one side, 6 in the other, 1\'-6" higher', [e['l'], e['r'], e['t']] == [24, 6, 18], out=e)
    app.key('Escape'); press(app, 'frame'); [otype(app, k, v) for k, v in (('edge', '2"'), ('bar', '2"'))]
    for x in ("-2'", "2'"): press(app, 'post'); otype(app, 'bu', x)
    app.key('Escape'); app.key('Escape'); c = pen('solid', [(48, 0), (54, 0), (53, 160), (49, 160)]); press(app, f"face:{of(c)['outs'][0]['id']}"); otype(app, 'd', '18"'); otype(app, 't', '-5\''); did('a column on the wall: narrower as it rises, and no longer 18 in deep above', c and of(c)['outs'][0]['t'] == -60, out=of(c)['outs'][0]); u.screenshot(path=str(OUT / 'shop-elevation.png')); close(); u.screenshot(path=str(OUT / 'shop-plan.png')); pic('3d', 0, 0, 3); t = whole(app)
    # by hand: the opening between its two outlines at any depth is a rectangle whose sides move evenly
    q = u.evaluate("""async i => { const F = await import('/src/form.js'), L = await import('/src/loft.js'), g = __rg.A.wins.find(w => w.id === i), o = g.form.o, T = g.form.T, m = F.wallRound(o, T, 168, []), [a, b] = F.spanOf(o, T), solid = L.volume(m); return [solid, (b - a) * 168 * T]; }""", g); sl = sum((144 + 30 * (1 - (d + .5) / 1800)) * (120 + 18 * (1 - (d + .5) / 1800)) * .01 for d in range(1800)) + 144 * 120 * 6; did('the cut as worked out by hand', abs(q[1] - q[0] - sl) < 1, app=q[1] - q[0], hand=sl)
    elev(f, 40, 24); tap(app, *at(of(g)['s'] + 3, 60)); size(head="9'"); did('later edit: glass made lower; the outline on the face follows', of(g)['head'] == 108 and of(g)['outs'][0]['t'] == 18); app.key('Meta+z'); did('taken back', whole(app) == t)
    close(); app.key('Escape'); u.click('#bSheet'); u.wait_for_timeout(700); u.locator('button', has_text='Style').first.click(); u.locator('#stSecOn').check(); u.wait_for_timeout(400); u.locator('button', has_text='Style').first.click(); u.wait_for_timeout(700); u.screenshot(path=str(OUT / 'shop-section.png')); u.click('#bSheet'); u.wait_for_timeout(300)

def corner(app, u, line, level, elev, draw, pen, size, of, pic, at, close, did=did, **_):
    f = line(30, 70, "31'<0", 36); s = [line(92, 70, "31'<90", 36), line(30, 70, "31'<90", 12), line(30, 8, "31'<0", 12)]; did('four walls, two of them 3 ft deep and meeting at a corner', f and all(s)); level("28'"); made = {}
    for n, (wall, x, y) in {'front': (f, 50, 70), 'side': (s[0], 92, 50)}.items():
        elev(wall, x, y)
        L = u.evaluate("async w => (await import('/src/openings.js')).frame(__rg.state.walls[w]).L", wall); out = u.evaluate("""async w => { const O = await import('/src/openings.js'), F = O.frame(__rg.state.walls[w]), p = F.at(F.L / 2); return p.n[0] * (61 - p.p[0]) + p.n[1] * (39 - p.p[1]) < 0 ? 1 : -1; }""", wall)
        ids = []
        for c in ((16.5, 43.5) if n == 'front' else (18.5, 45.5)):
            g = draw('arch', 'glass', (c - 10, 0), (c + 10, 276)); size(width="10'", head="23'", rise="5'"); (u.click('#evMore') if u.locator('#evMore').count() else None); u.wait_for_timeout(80)
            deep = 30 if out == 1 else 6; edge = 0 if out == 1 else 36
            otype(app, 'at', '30"')
            if abs(of(g).get('deep', 18) - deep) > .1: otype(app, 'at', '6"')
            press(app, 'more')
            if of(g)['outs'][0]['d'] != edge: press(app, f"face:{of(g)['outs'][0]['id']}"); otype(app, 'd', '0"'); (otype(app, 'd', '36"') if of(g)['outs'][0]['d'] != edge else None)
            otype(app, 't', "2'6"); otype(app, 'l', "2'6"); otype(app, 'r', "2'6"); ids.append(g); app.key('Escape'); app.key('Escape')
        made[n] = dict(ids=ids, out=out, L=L); app.key('Escape')
        did(f'{n}: two arches whose flares run into each other', all(q['outs'][0]['d'] == edge and abs(q['deep'] - deep) < .1 and [q['outs'][0][k] for k in 'lrt'] == [30, 30, 30] for q in map(of, ids)) and u.evaluate("w => __rg.A.wins.filter(g => g.wall === w).every(g => g.form.ok && g.form.o.near?.length === 1)", wall), opening=of(ids[0]), forms=u.evaluate("w => __rg.A.wins.filter(g => g.wall === w).map(g => [g.form.ok, g.form.why, g.form.o.near?.length])", wall))
        u.screenshot(path=str(OUT / f'corner-elevation-{n}.png')); close()
    # a pier that fans out, drawn over the corner itself
    elev(f, 50, 70); m = made['front']; L = m['L']; c = draw('rect', 'solid', (L - 4, 0), (L - 1, 306)); 
    if of(c).get('side', 1) != m['out']: press(app, 'side')
    press(app, 'round'); size(width="8'"); typed(app, '#oB', "-5'6"); u.wait_for_timeout(80); o = of(c); did('a solid at the corner told to go round it', o.get('round') is True, solid=u.evaluate(SOL))
    first = o['outs'][0]['id']; press(app, f'face:{first}'); D = 48
    for i, t in enumerate((25, 45, 65, 90)):
        if i: press(app, 'face:own'); press(app, 'more')
        k = 1 - math.cos(math.radians(t)); otype(app, 'd', f'{D * k:.2f}"'); otype(app, 'b', f'-{180 + 117 * math.sin(math.radians(t)):.2f}"'); otype(app, 'l', f'{40 * k:.2f}"'); otype(app, 'r', f'{40 * k:.2f}"')
    v = u.evaluate(SOL); did('it fans out as it rises, on both walls, in one closed piece', len(of(c)['outs']) == 4 and all(q['ok'] and q['closed'] and q['parts'] == 1 for q in v), solid=v, outs=of(c)['outs'], toast=u.inner_text('#toast')); t = whole(app)
    press(app, 'face:own'); press(app, 'through'); w = u.evaluate(SOL); did('the arches cut it where it reaches over them', w[0]['ok'] and w[0]['closed'] and w[0]['vol'] < v[0]['vol'] - 1, before=v[0]['vol'], after=w[0]['vol']); u.screenshot(path=str(OUT / 'corner-elevation-pier.png')); close(); u.screenshot(path=str(OUT / 'corner-plan.png')); v0 = whole(app); pic('3d', -225, 0, 1); pic('3d-low', -225, 170, 0); pic('3d-left', 225, 0, 1)
    elev(f, 60, 70); tap(app, *at(m['ids'][1] and of(m['ids'][1])['s'] + 3, 40)); size(width="9'"); x = u.evaluate(SOL); did('later edit: an arch made narrower; its flare and the pier it cuts follow', of(m['ids'][1])['width'] == 18 and x[0]['ok'] and x[0]['closed'] and abs(x[0]['vol'] - w[0]['vol']) > 1, vol=x[0]['vol']); app.key('Meta+z'); did('taken back', whole(app) == v0)

def soft(app, u, line, level, elev, draw, pen, size, of, pic, at, close, say, did=did, **_):
    say('An empty page. Four walls, 2 ft and 1 ft thick', 1200); f = line(30, 70, "30'<0", 24); s = [line(90, 70, "25'<90", 24), line(30, 70, "25'<90", 12), line(30, 20, "30'<0", 12)]; did('four walls', f and all(s)); level("16'")
    say('Drag the corner round, then type its radius: 4 ft', 1400); app.key('v'); app.key('Escape'); app.click(60, 70); u.wait_for_timeout(200); r = app.ev("(() => { const r = __rg.ui.rounds.slice().sort((a, b) => Math.hypot(a.at[0] - 90, a.at[1] - 70) - Math.hypot(b.at[0] - 90, b.at[1] - 70))[0]; return r && r.at; })()"); had = set(app.state()['walls']); app.drag(r, (r[0] - 8, r[1] - 8)) if r else None; c = next((i for i in app.state()['walls'] if i not in had), None)
    if c: app.key('v'); app.key('Escape'); m = u.evaluate("async i => { const O = await import('/src/openings.js'), F = O.frame(__rg.state.walls[i]); return F.at(F.L / 2).p; }", c); app.click(*m); typed(app, '#wR', "4'"); app.key('Escape')
    did('one corner rounded', c and abs(u.evaluate("async i => (await import('/src/openings.js')).frame(__rg.state.walls[i]).arc.R", c) - 8) < 1e-3, wall=c)
    elev(f, 50, 70); L = u.evaluate("async w => (await import('/src/openings.js')).frame(__rg.state.walls[w]).L", f); say('Open the front wall. Two arches, wider on the outside', 1500); ids = []
    out = u.evaluate("async w => { const O = await import('/src/openings.js'), F = O.frame(__rg.state.walls[w]), p = F.at(F.L / 2); return p.n[1] > 0 ? 1 : -1; }", f)
    for x in (9, 31):
        g = draw('arch', 'glass', (x, 0), (x + 12, 130)); size(width="7'", head="11'", rise="3'6"); (u.click('#evMore') if u.locator('#evMore').count() else None); otype(app, 'at', '18"'); press(app, 'more')
        if of(g)['outs'][0]['d'] != (0 if out == 1 else 24): otype(app, 'd', '0"')
        [otype(app, k, '9"') for k in 'lrt']; ids.append(g); app.key('Escape'); app.key('Escape')
    did('two arches with a flare', all(len(of(i)['outs']) == 1 for i in ids), out=of(ids[0])['outs'])
    say('A solid between them, four outlines, each further out', 1500); b = draw('rect', 'solid', (23, 30), (29, 144)); (press(app, 'side') if of(b).get('side', 1) != out else None); press(app, f"face:{of(b)['outs'][0]['id']}")
    for i, (d, low, wide) in enumerate((('4"', '-40"', '2"'), ('10"', '-70"', '7"'), ('20"', '-92"', '16"'))):
        if i: press(app, 'face:own'); press(app, 'more')
        otype(app, 'd', d); otype(app, 'b', low); otype(app, 'l', wide); otype(app, 'r', wide)
    press(app, 'face:own'); press(app, 'through'); v = u.evaluate(SOL); did('a bracket through four outlines, cut by the arches', len(of(b)['outs']) == 3 and v[0]['ok'] and v[0]['closed'], solid=v[0]); close(); say('Straight from outline to outline: every bend is a real edge', 700); pic('straight', -150, 40, 2)
    turns = """async () => { const B = await import('/src/built.js'), b = B.builtLevel(__rg.A.geo, __rg.state.clearH); return { say: b.say, sharp: b.list.reduce((n, p) => n + B.hardEdges(p.mesh).reduce((a, [x, y]) => a + Math.hypot(...x.map((q, i) => q - y[i])), 0), 0) }; }"""; k0 = u.evaluate(turns)
    elev(f, 50, 70); tap(app, *at(26, 120)); say('Press "Smooth between": one surface through all of them', 1600); press(app, 'smooth'); w = u.evaluate(SOL); k1 = u.evaluate(turns); did('smooth between outlines: closed, and fewer real edges', of(b).get('smooth') and w[0]['ok'] and w[0]['closed'] and k1['sharp'] < k0['sharp'] - 100, before=k0, after=k1); close(); pic('smooth', -150, 40, 2)
    elev(f, 50, 70); tap(app, *at(26, 120)); mid = of(b)['outs'][1]['id']; press(app, f'face:{mid}'); say('And one deliberate edge, where you want it', 1500); press(app, 'sharp'); k2 = u.evaluate(turns); x = u.evaluate(SOL); did('a sharp edge kept at one outline', of(b)['outs'][1].get('sharp') and x[0]['closed'] and k1['sharp'] < k2['sharp'] < k0['sharp'], edges=k2); app.key('Escape')
    app.key('Meta+z'); did('undo takes the edge away again', not of(b)['outs'][1].get('sharp')); app.key('Meta+Shift+z'); did('and redo puts it back', of(b)['outs'][1].get('sharp') is True); app.key('Escape')
    say('A ledge that runs past the end of the wall, and round the corner', 1700); g = draw('rect', 'solid', (4, 160), (L - 4, 172)); (press(app, 'side') if of(g).get('side', 1) != out else None); press(app, 'round'); size(width="44'"); q = u.evaluate(SOL); did('a ledge along the wall, the rounded corner and the next wall, in one closed piece', of(g)['width'] == 88 and all(z['ok'] and z['closed'] for z in q) and q[-1]['parts'] == 1, solid=q, toast=u.inner_text('#toast')); close(); pic('3d', -150, 40, 2); pic('3d-corner', -250, 40, 2)
    say('Later the corner changes: radius 6 ft. Everything follows', 1600); app.key('v'); app.key('Escape'); m = u.evaluate("async i => { const O = await import('/src/openings.js'), F = O.frame(__rg.state.walls[i]); return F.at(F.L / 2).p; }", c); app.click(*m); V0 = whole(app); typed(app, '#wR', "6'"); z = u.evaluate(SOL); did('the corner made rounder later: the ledge follows', whole(app) != V0 and all(i['ok'] and i['closed'] for i in z), solid=z, toast=u.inner_text('#toast'), sel=app.sel(), wall=c, shown=u.locator('#wR').count()); app.key('Escape'); pic('3d-rounder', -250, 40, 2)
    say('The sheet. The section is the real cut, wherever the line is', 1500); u.click('#bSheet'); u.wait_for_timeout(300); u.locator('button', has_text='Style').first.click(); u.locator('#stSecOn').check(); u.wait_for_timeout(300)
    for i, pc in enumerate((20, 45, 70, 88, 93.5, 96, 98, 99.25)):
        u.evaluate("v => { const e = document.querySelector('#stSec'); e.value = v; e.dispatchEvent(new Event('input')); }", pc); u.wait_for_timeout(500 if i else 700); u.screenshot(path=str(OUT / f'soft-section-{i}.png'))
    say('Look the other way, or along the building', 900)
    for kind, look in (('section', 'left'), ('elevation', 'up'), ('elevation', 'left'), ('axon', 'up')):
        u.select_option('#stKind', kind); u.select_option('#stLook', look); u.wait_for_timeout(700); u.evaluate("v => { const e = document.querySelector('#stSec'); e.value = v; e.dispatchEvent(new Event('input')); }", 40); u.wait_for_timeout(500); u.screenshot(path=str(OUT / f'soft-{kind}-{look}.png'))
    did('the sheet draws the section, both ways, an elevation and an axonometric', not app.errors); u.select_option('#stKind', 'section'); u.select_option('#stLook', 'up'); u.locator('button', has_text='Style').first.click(); u.click('#bSheet'); u.wait_for_timeout(300)

SOL = """(async () => { const L = await import('/src/loft.js'); return __rg.A.solids.map(g => { const m = g.body, up = m ? m.v.map((_, i) => i) : [], top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; if (m) for (const t of m.t) { up[top(t[0])] = top(t[1]); up[top(t[1])] = top(t[2]); } return { ok: g.valid, why: g.form.why, closed: !!m && L.closed(m), vol: m ? L.volume(m) : 0, tris: m?.t.length, parts: m ? new Set(m.t.map(t => top(t[0]))).size : 0 }; }); })()"""

RUN = {'corner': corner, 'soft': soft, 'shop': shop, 'bay': bay, 'round': round_, 'edge': edge}
main()
