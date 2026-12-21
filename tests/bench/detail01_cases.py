"""DETAIL-01: three different fronts, the same routine after each kind of edit. Existing tools only; real mouse and keyboard (user.py lint).
  OUT=folder python tests/bench/detail01_cases.py draw store|block          draws the test front from a blank page (test data, not real buildings)
  OUT=folder python tests/bench/detail01_cases.py run hotel|store|block     count, then outline, then support; after each: cancel, undo, redo, save, reopen, and the next edit is made on the reopened copy
hotel = the copy of Sediment with hand-placed piers. -> OUT/NAME.case.json, pictures, plans, IFC of every level before and after"""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
GRAPH = "JSON.stringify(Object.fromEntries(window.__rg.project.levelOrder.map(l => [l, 0]))) + JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {} })"
SHOWN = """() => ({ ways: [...document.querySelectorAll('[data-w]')].map(b => ({ k: b.dataset.w, on: b.getAttribute('aria-selected') === 'true', says: b.innerText.replace(/\\s*\\n\\s*/g, ' | ') })), cap: document.querySelector('#evCap')?.textContent, n: document.querySelector('#evNum')?.value })"""
HOW = {'hotel': dict(count=8, field=('rise', "3'"), move=2.5), 'store': dict(count=3, field=('semi', None), move=0), 'block': dict(count=3, field=('width', "5'"), move=3)}
act, name = argv[1:3]
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        def near(u, p, sc):
            for _ in range(4):
                u.zoom_to(p[0] - 360 / sc, p[1] - 310 / sc, p[0] + 360 / sc, p[1] + 310 / sc); x, y = u.scr(*p)
                if 400 < x < 1020 and 220 < y < 700: return
        def field(q, v): pg.fill(q, v); pg.press(q, 'Enter'); pg.wait_for_timeout(200)
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(150)
        def at(w, s): L = math.dist((w['x1'], w['y1']), (w['x2'], w['y2'])); t = s / L; return (w['x1'] + (w['x2'] - w['x1']) * t, w['y1'] + (w['y2'] - w['y1']) * t)
        def pick(o): free(u); p = at(u.state()['walls'][o['wall']], o['s'] + o['width'] / 2); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); return u.read('window.__rg.ui.sel')
        def elev(o): g = pick(o); assert g == o['id'], ('picked', g, 'not', o['id']); u.key('i'); pg.wait_for_timeout(700)
        def ask(n):
            u.css('#evRep'); pg.wait_for_timeout(300)
            for _ in range(60):
                k = int(pg.input_value('#evNum'))
                if k == n: break
                u.css('#evLess' if k > n else '#evMore'); pg.wait_for_timeout(50)
            pg.wait_for_timeout(300); return u.read(SHOWN)
        if act == 'draw':
            x, y = u.scr(20, 60); pg.mouse.move(420, 660); [pg.mouse.wheel((x - 420) / 4 or 1, (y - 620) / 4) for _ in range(4)]; L = 60 if name == 'store' else 40
            def line(x, y, t, first=False):
                u.key('w') if u.read('window.__rg.ui.tool') != 'wall' else None
                if not first: near(u, (x, y), 8)
                u.click(x, y); u.type(t); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape'); u.key('Escape') if u.read('!!window.__rg.ui.chain') else None
            line(20, 60, f"{L}'<0", True); line(20, 60, "20'<90"); line(20 + 2 * L, 60, "20'<90"); line(20, 20, f"{L}'<0"); front = next(w['id'] for w in u.state()['walls'].values() if w['y1'] == w['y2'] == 60)
            K = {}      # the elevation's scale, read off the first shape drawn, so that the next can be aimed
            def draw(px, w, sill, head):
                e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; h = px if px > 1 else e['x'] + e['width'] * px; had = set(u.state()['wins'])
                pg.mouse.move(h - 12, g); pg.mouse.down(); pg.mouse.move(h, g - 25, steps=4); pg.mouse.move(h + 12, g - 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(250)
                i = next(i for i in u.state()['wins'] if i not in had); z = u.state()['wins'][i]; K.update(k=24 / z['width'], x=h - 12 - z['s'] * 24 / z['width'])
                for k, v in (('width', w), ('head', head), ('sill', sill)): field(f'[data-f={k}]', v)
                return next(i for i in u.state()['wins'] if i not in had)
            free(u); near(u, (30, 60), 8); u.click(30, 60); u.css('#wElev'); pg.wait_for_timeout(500); u.css('[data-sh=rect]'); u.css('[data-fi=glass]')
            if name == 'store':
                draw(.3, "6'", "2'", "8'"); q = ask(4); print('windows offered', q); u.css(f'[data-w="{q["ways"][0]["k"]}"]'); u.css('#evUse'); pg.wait_for_timeout(400); shut()
                s = u.state(); W = sorted(s['wins'].values(), key=lambda o: o['s']); m = (W[0]['s'] + W[0]['width'] + W[1]['s']) / 2; free(u); p = at(s['walls'][front], W[0]['s'] / 2); near(u, p, 8); u.click(*p); pg.wait_for_timeout(200); u.css('#wElev'); pg.wait_for_timeout(500); pg.screenshot(path=str(OUT / 'store-draw.png')); e = pg.locator('#evC').bounding_box(); u.css('[data-sh=rect]')
                d = draw(K['x'] + m * K['k'], "4'", '0"', "7'6"); shut(); elev(u.state()['wins'][d]); u.css('#evDoor'); pg.wait_for_timeout(250); q = ask(3); print('doors offered', q); u.css(f'[data-w="{q["ways"][0]["k"]}"]'); u.css('#evUse'); pg.wait_for_timeout(400)
                D = [o for o in u.state()['wins'].values() if o['sill'] == 0]; print('after repeating the entrance, a door in each?', [[o['id'], bool(o.get('door'))] for o in D]); shut()
                for o in D:      # the tool puts the door only in the one picked: the others are made one at a time
                    if not o.get('door'): elev(o); u.css('#evDoor'); pg.wait_for_timeout(200); shut()
            else:
                draw(.32, "7'", '0"', "8'"); shut(); o = next(iter(u.state()['wins'].values())); elev(o); u.css('#evDoor'); pg.wait_for_timeout(200); shut(); o = next(iter(u.state()['wins'].values())); line(round((20 + o['s'] + o['width'] * .8) * 2) / 2, 60, "8'<90")
            print('drawn', name, json.dumps([[o['id'], round(o['s'] / 2, 2), o['width'] / 2, o['sill'], o['head'], bool(o.get('door'))] for o in sorted(u.state()['wins'].values(), key=lambda o: o['s'])]), 'marks', u.read(SNAP)['red'], u.errors); free(u); saved(u, f'{name}.json')
        else:
            H = HOW[name]; opened(u, OUT / f'{name}.json'); two = len(levels(u)) > 1; level(u, 0); s = u.state(); R = {'name': name, 'stages': []}
            straight = [o for o in s['wins'].values() if s['walls'][o['wall']]['y1'] == s['walls'][o['wall']]['y2']]; wid = straight[0]['wall']; first = [o for o in straight if o['wall'] == wid]; row = first[0].get('row') if name != 'store' else next(o['row'] for o in first if o['sill'] > 0)
            mine = lambda: sorted((o for o in u.state()['wins'].values() if o['wall'] == wid and (o.get('row') == row if row else True)), key=lambda o: o['s'])
            def look():
                q = u.state(); T = sorted(q['wins'].values(), key=lambda o: (o['wall'], o['s'])); out = {'openings': [{'id': o['id'], 'wall': o['wall'], 'left_in': round(o['s'] * 6, 3), 'width_in': round(o['width'] * 6, 3), 'sill': o['sill'], 'head': o['head'], 'shape': o.get('shape'), 'fill': o.get('fill') or 'glass', 'door': o.get('door'), 'row': o.get('row')} for o in T if o['wall'] == wid], 'others': json.dumps([o for o in T if o['wall'] != wid], sort_keys=True), 'doors': sorted(q['doors'])}
                out['cut'] = {}; out['marks'] = {}
                for i in range(len(levels(u))):
                    level(u, i) if two else None; v = u.read("Object.fromEntries((window.__rg.A.wins || []).map(w => [w.id, w.valid]))"); out['cut'][f'L{i+1}'] = {o['id']: next((x for k, x in v.items() if k == o['id'] or k.startswith('up:' + o['id'] + ':')), None) for o in out['openings']}; out['marks'][f'L{i+1}'] = u.read(SNAP)['red']
                level(u, 0) if two else None; return out
            def pictures(t):
                elev(mine()[0]); pg.screenshot(path=str(OUT / f'{name}-{t}-elev.png')); shut(); u.css('#bFit'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{name}-{t}-plan.png')); u.css('#b3d'); pg.wait_for_timeout(900)
                if two and not u.read('document.getElementById("bWhole").classList.contains("on")'): u.css('#bWhole'); pg.wait_for_timeout(900)
                pg.screenshot(path=str(OUT / f'{name}-{t}-3d.png')); u.css('#b3d'); pg.wait_for_timeout(300)
            def ifc(t):
                for i in range(len(levels(u))):
                    level(u, i) if two else None; free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{t}-L{i+1}'] = pg.inner_text('.ifc-lists')[:900]
                    with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                    d.value.save_as(OUT / f'{name}{"0" if t == "before" else ""}-after-L{i+1}.ifc'); pg.wait_for_timeout(400); u.key('Escape') if pg.query_selector('#ifcDlg') else None
                level(u, 0) if two else None
            def count(n):
                def go(): elev(next((o for o in mine() if o.get('door')), mine()[0])); return ask(n)
                def no(): go(); u.css('#evNot'); pg.wait_for_timeout(200); shut()
                def yes():
                    q = go(); w = q['ways'][0]['k']; u.css(f'[data-w="{w}"]'); pg.wait_for_timeout(250); u.css('#evUse'); pg.wait_for_timeout(500); said = pg.inner_text('#ask') if pg.locator('#ask').count() and pg.locator('#ask').is_visible() else ''; shut(); return {'offered': [x['says'] for x in q['ways']], 'chose': w, 'asked': said}
                return no, yes
            def outline():
                k, v = H['field']
                def no(): elev(mine()[0]); pg.fill('[data-f=width]', "3'1"); pg.press('[data-f=width]', 'Escape'); pg.wait_for_timeout(200); shut()
                def yes():
                    elev(mine()[0]); u.css('#evSemi') if k == 'semi' else field(f'[data-f={k}]', v); pg.wait_for_timeout(300); shut(); return [k, v]
                return no, yes
            def support():
                """a support is any wall that meets the front: the hotel's piers, the storefront's party wall (drawn here first), the blocked front's cross wall"""
                q = u.state(); F = q['walls'][wid]; y = F['y1']; S = [w for w in q['walls'].values() if w['id'] != wid and w['x1'] == w['x2'] and min(abs(w['y1'] - y), abs(w['y2'] - y)) < 5 and min(F['x1'], F['x2']) + 1 < w['x1'] < max(F['x1'], F['x2']) - 1]; W = mine(); x0 = F['x1']; o = W[len(W) // 2]; edge = x0 + o['s']; w = min(S, key=lambda w: abs(w['x1'] - edge)); a = (w['x1'], (w['y1'] + w['y2']) / 2); to = (edge + o['width'] * .3, a[1]); near(u, a, 9)
                def no(): u.move(*a); pg.mouse.down(); pg.mouse.move(*u.scr(*to), steps=8); u.key('Escape'); pg.mouse.up(); pg.wait_for_timeout(250); free(u)
                def yes(): near(u, a, 9); u.drag(a, to); pg.wait_for_timeout(400); z = u.state()['walls'][w['id']]; free(u); return {'support': w['id'], 'from_ft': w['x1'] / 2, 'to_ft': z['x1'] / 2, 'into': o['id']}
                return no, yes
            def stage(t, make):
                global u, pg
                g0, d0 = u.read(GRAPH), u.read(DOC); no, yes = make(); no(); r = {'stage': t, 'cancel_leaves_plan': u.read(GRAPH) == g0, 'cancel_leaves_file': u.read(DOC) == d0}; b0 = look(); r['did'] = yes(); g1 = u.read(GRAPH); r['changed'] = g1 != g0
                u.css('#bUndo'); pg.wait_for_timeout(300); r['undo'] = u.read(GRAPH) == g0; u.css('#bRedo'); pg.wait_for_timeout(300); r['redo'] = u.read(GRAPH) == g1; a = look(); ids = lambda z: [o['id'] for o in z['openings']]; D = lambda z: {o['id']: o['door'] for o in z['openings'] if o['door']}
                r.update(kept_ids=len(set(ids(b0)) & set(ids(a))), openings=[len(ids(b0)), len(ids(a))], doors=[D(b0), D(a)], doors_same=D(b0) == D(a), other_walls_same=b0['others'] == a['others'], moved_in={o['id']: round(o['left_in'] - next(p['left_in'] for p in b0['openings'] if p['id'] == o['id']), 2) for o in a['openings'] if o['id'] in ids(b0) and abs(o['left_in'] - next(p['left_in'] for p in b0['openings'] if p['id'] == o['id'])) > .01}, cut={k: f'{sum(x is True for x in v.values())}/{len(v)}' for k, v in a['cut'].items()}, marks=a['marks'], errors=list(u.errors))
                f = f'{name}-{len(R["stages"]) + 1}.json'; saved(u, f); u.p.context.close(); u = window(b); pg = u.p; opened(u, OUT / f); r['reopened'] = u.read(GRAPH) == g1; R['stages'].append(r); print(name, json.dumps(r), flush=True)
            R['start'] = look(); print(name, 'start', json.dumps({k: R['start'][k] for k in ('cut', 'marks')}), len(R['start']['openings'])); pictures('before'); ifc('before')
            (OUT / f'{name}0.fit.json').write_text(json.dumps({'after': R['start']}))
            stage('count', lambda: count(H['count'])); stage('outline', outline)
            if name == 'store':      # a front with nothing behind it: a party wall arrives later, then moves
                q = u.state(); F = q['walls'][wid]; W = sorted((o for o in q['wins'].values() if o['wall'] == wid), key=lambda o: o['s']); gap = max(((B['s'] - A['s'] - A['width'], A['s'] + A['width'] + 1.5) for A, B in zip(W, W[1:]))); u.key('w'); near(u, (F['x1'] + round(gap[1]), 60), 8); u.click(F['x1'] + round(gap[1]), 60); u.type("10'<90"); u.key('Enter'); pg.wait_for_timeout(300); u.key('Escape'); free(u); R['party_wall_marks'] = look()['marks']
            stage('support', support); stage('count again', lambda: count(H['count'])); R['end'] = look(); pictures('after'); ifc('after'); (OUT / f'{name}.fit.json').write_text(json.dumps({'after': R['end']})); R['errors'] = u.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{name}.case.json').write_text(json.dumps(R, indent=1))
        b.close()
finally: srv.terminate()
