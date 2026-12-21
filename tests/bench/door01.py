"""DOOR-01: repeating an entrance has to give whole entrances. Real mouse and keyboard only (user.py lint); reads only to compare. Works on copies in OUT.
  OUT=folder python tests/bench/door01.py draw slant|shop|block     test fronts from a blank page, not real buildings: one entrance each, not repeated yet
  OUT=folder python tests/bench/door01.py run slant|shop|block|hotel
Every step: what the preview says and holds, Cancel, then the same again and Use this, Undo, Redo, save, reopen in a new window; the next step is made there.
-> OUT/NAME.door.json (id and host of every opening and door after every step), pictures, plans, IFC of every level at the start and the end"""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
GRAPH = "JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {} })"
# every opening and its door, with where the app itself puts and draws the door: from the plan, or from the preview
TABLE = """(pre) => { const g = window.__rg, p = pre ? g.preview : { s: g.state, A: g.A }; if (!p) return null; const r = (v) => Math.round(v * 6000) / 1000;
  return Object.values(p.s.wins).sort((a, b) => a.wall < b.wall ? -1 : a.wall > b.wall ? 1 : a.s - b.s).map(o => { const d = p.A.doors.find(q => q.inside === o.id), w = p.A.wins.find(q => q.id === o.id); return { id: o.id, host: o.wall, row: o.row ?? null, left_in: r(o.s), width_in: r(o.width), sill: o.sill, head: o.head, cut: !!w?.valid,
    door: o.door ? { width_in: r(o.door.width), head_in: o.door.head, swing: o.door.swing } : null, drawn: d ? { id: d.id, host: d.wall, left_in: r(d.s0), width_in: r(d.s1 - d.s0), open: !!d.valid } : null }; }); }"""
WAYS = """() => ({ cards: [...document.querySelectorAll('[data-w]')].map(b => ({ k: b.dataset.w, no: b.classList.contains('no'), says: b.innerText.replace(/\\s*\\n\\s*/g, ' | ') })), n: document.querySelector('#evNum')?.value })"""
STEPS = {'slant': [('repeat', 3), ('repeat', 2), ('repeat', 3), ('edit', 1), ('repeat', 2), ('repeat', 4)], 'shop': [('repeat', 3), ('windows', 3), ('edit', 1), ('windows', 4), ('repeat', 2)], 'block': [('repeat', 3), ('support', 0), ('repeat', 3), ('repeat', 9)], 'hotel': [('repeat', 8), ('repeat', 10)]}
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
            free(u); pg.wait_for_timeout(120)
        def at(w, s): L = math.dist((w['x1'], w['y1']), (w['x2'], w['y2'])); return (w['x1'] + (w['x2'] - w['x1']) * s / L, w['y1'] + (w['y2'] - w['y1']) * s / L)
        def elev(o): free(u); p = at(u.state()['walls'][o['wall']], o['s'] + o['width'] / 2); near(u, p, 8); u.click(*p); pg.wait_for_timeout(200); g = u.read('window.__rg.ui.sel'); assert g == o['id'], ('picked', g, 'not', o['id']); u.key('i'); pg.wait_for_timeout(600)
        def number(n):
            u.css('#evRep') if pg.locator('#evRep').count() else None; pg.wait_for_timeout(200); field('#evNum', str(n)); pg.wait_for_timeout(250); return u.read(WAYS)
        if act == 'draw':
            x, y = u.scr(20, 60); pg.mouse.move(420, 660); [pg.mouse.wheel((x - 420) / 4 or 1, (y - 620) / 4) for _ in range(4)]; L = {'shop': 60, 'block': 40, 'slant': 50}[name]; turn = 20 if name == 'slant' else 0
            def line(x, y, t, first=False):
                u.key('w') if u.read('window.__rg.ui.tool') != 'wall' else None; near(u, (x, y), 8) if not first else None
                u.click(x, y); u.type(t); u.key('Enter'); pg.wait_for_timeout(250); u.key('Escape'); u.key('Escape') if u.read('!!window.__rg.ui.chain') else None
            line(20, 60, f"{L}'<{turn}", True); front = next(iter(u.state()['walls'])); F = u.state()['walls'][front]
            if not turn: line(20, 60, "20'<90"); line(20 + 2 * L, 60, "20'<90"); line(20, 20, f"{L}'<0")
            K = {}
            def draw(px, w, sill, head):
                e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; h = px if px > 1 else e['x'] + e['width'] * px; had = set(u.state()['wins'])
                pg.mouse.move(h - 12, g); pg.mouse.down(); pg.mouse.move(h, g - 25, steps=4); pg.mouse.move(h + 12, g - 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(250)
                i = next(i for i in u.state()['wins'] if i not in had); z = u.state()['wins'][i]; K.update(k=24 / z['width'], x=h - 12 - z['s'] * 24 / z['width'])
                for k, v in (('width', w), ('head', head), ('sill', sill)): field(f'[data-f={k}]', v)
                return i
            free(u); p = at(F, 10); near(u, p, 8); u.click(*p); u.css('#wElev'); pg.wait_for_timeout(500); u.css('[data-sh=arch]' if name == 'slant' else '[data-sh=rect]'); u.css('[data-fi=glass]')
            if name == 'shop':
                draw(.3, "6'", "2'", "8'"); q = number(4); u.css(f'[data-w="{q["cards"][0]["k"]}"]'); u.css('#evUse'); pg.wait_for_timeout(300); shut(); W = sorted(u.state()['wins'].values(), key=lambda o: o['s']); m = (W[0]['s'] + W[0]['width'] + W[1]['s']) / 2; p = at(F, W[0]['s'] / 2); near(u, p, 8); u.click(*p); pg.wait_for_timeout(200); u.css('#wElev'); pg.wait_for_timeout(500); u.css('[data-sh=rect]'); d = draw(K['x'] + m * K['k'], "4'", '0"', "7'6")
            else: d = draw(.4 if name == 'slant' else .32, "8'" if name == 'slant' else "7'", '0"', "8'6" if name == 'slant' else "8'")
            shut(); elev(u.state()['wins'][d]); u.css('#evDoor'); pg.wait_for_timeout(200); field('[data-f=dw]', {'shop': "3'2", 'block': "6'", 'slant': "5'"}[name]); field('[data-f=dh]', {'shop': "7'", 'block': "7'2", 'slant': "4'"}[name])
            if name != 'block': u.css('#evSwing')      # opens in: not what a new entrance does by itself
            shut(); o = u.state()['wins'][d]
            if name == 'block': line(round((20 + o['s'] + o['width'] * .8) * 2) / 2, 60, "8'<90")
            free(u); print(name, json.dumps(u.read(TABLE, False)), u.errors); saved(u, f'{name}.json')
        else:
            opened(u, OUT / f'{name}.json'); two = len(levels(u)) > 1; level(u, 0) if two else None; T0 = u.read(TABLE, False); e0 = next(o for o in T0 if o['door']); wid = e0['host']; R = {'name': name, 'start': T0, 'steps': []}; ROW = {'e': e0['id']}
            def group(what):      # the openings that a step is about: the entrance's row, or the windows'
                W = [o for o in u.state()['wins'].values() if o['wall'] == wid]; o = next((o for o in W if o['id'] == ROW['e']), None) or next(o for o in W if o.get('door')); g = [q for q in W if q['id'] == o['id'] or (o.get('row') and q.get('row') == o['row'])]
                if what == 'windows': g = [q for q in W if q not in g]
                return sorted(g, key=lambda q: q['s'])
            def cuts():
                if not two: return None
                out = {}
                for i in range(len(levels(u))): level(u, i); out[f'L{i + 1}'] = [sum(w for w in v), len(v)] if (v := u.read("window.__rg.A.wins.filter(w => !w.virtual || w.from).map(w => w.valid)")) else [0, 0]
                level(u, 0); return out
            def pictures(t):
                elev(group('repeat')[0]); pg.screenshot(path=str(OUT / f'{name}-{t}-elev.png')); shut(); u.css('#bFit'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{name}-{t}-plan.png')); u.css('#b3d'); pg.wait_for_timeout(900)
                if two and not u.read('document.getElementById("bWhole").classList.contains("on")'): u.css('#bWhole'); pg.wait_for_timeout(700)
                pg.screenshot(path=str(OUT / f'{name}-{t}-3d.png')); u.css('#b3d'); pg.wait_for_timeout(200)
            def ifc(t):
                for i in range(len(levels(u))):
                    level(u, i) if two else None; free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{t}-L{i+1}'] = pg.inner_text('.ifc-lists')[:900]
                    with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                    d.value.save_as(OUT / f'{name}-{t}-L{i+1}.ifc'); pg.wait_for_timeout(300); u.key('Escape') if pg.query_selector('#ifcDlg') else None
                level(u, 0) if two else None
            def do(kind, v, r):
                """one step, made for real. The question the app may ask is read and answered 'Do it anyway'; what the preview held is kept to compare"""
                if kind in ('repeat', 'windows'):
                    elev(next((o for o in group(kind) if o.get('door')), group(kind)[0]) if kind == 'repeat' else group(kind)[0]); q = number(v); r['cards'] = q['cards']; may = [c for c in q['cards'] if not c['no']]
                    if not may: r['refused'] = True; return
                    u.css(f'[data-w="{may[0]["k"]}"]'); pg.wait_for_timeout(300); r['chose'] = may[0]['k']; r['preview'] = u.read(TABLE, True); pg.screenshot(path=str(OUT / f'{name}-{len(R["steps"]) + 1}-preview.png'))
                elif kind == 'edit':      # one copy only: narrower, and it opens the other way
                    o = group('repeat')[v]; r['edited'] = o['id']; elev(o); field('[data-f=dw]', "2'8"); u.css('#evSwing'); pg.wait_for_timeout(250); shut()
                elif kind == 'support':      # the wall that stood in the entrance is dragged into another one
                    q = u.state(); F = q['walls'][wid]; w = next(w for w in q['walls'].values() if w['x1'] == w['x2'] and F['x1'] + 1 < w['x1'] < F['x2'] - 1); o = group('repeat')[1]; a = (w['x1'], (w['y1'] + w['y2']) / 2); near(u, a, 9); u.drag(a, (F['x1'] + o['s'] + o['width'] * .3, a[1])); pg.wait_for_timeout(300); free(u)
            def use(r):
                u.css('#evUse'); pg.wait_for_timeout(400)
                if pg.locator('#ask').count() and pg.locator('#ask').is_visible(): r['asked'] = pg.inner_text('#ask').replace('\n', ' | '); r['nothing_changed_while_asked'] = u.read(GRAPH) == r['_g']; pg.screenshot(path=str(OUT / f'{name}-{len(R["steps"]) + 1}-asked.png')); u.css('#ask button >> nth=1'); pg.wait_for_timeout(400)
                shut()
            KEY = lambda T: [(o['id'], o['host'], o['left_in'], o['width_in'], json.dumps(o['door']), json.dumps(o['drawn']), o['cut']) for o in T or []]
            level(u, 0) if two else None; pictures('before'); ifc('before')
            for kind, v in STEPS[name]:
                r = {'step': f'{kind} {v}'}; g0, d0, T = u.read(GRAPH), u.read(DOC), u.read(TABLE, False); r['_g'] = g0; mark = lambda: u.read("window.__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg)")
                if kind in ('repeat', 'windows'):
                    do(kind, v, r); u.css('#evNot'); pg.wait_for_timeout(200); shut(); r['cancel_exact'] = u.read(GRAPH) == g0 and u.read(DOC) == d0
                    if r.get('refused'): r.pop('_g'); r['table'] = u.read(TABLE, False); R['steps'].append(r); print(name, json.dumps({k: x for k, x in r.items() if k != 'table'}), flush=True); continue
                    do(kind, v, r); use(r)
                else: do(kind, v, r)
                A = r['table'] = u.read(TABLE, False); g1 = u.read(GRAPH); r['preview_is_what_was_kept'] = KEY(r.pop('preview')) == KEY(A) if 'preview' in r else None
                n = len(json.loads(g1)['o']) >= 0 and u.read("window.__rg.project && 1"); k = 0
                while u.read(GRAPH) != g0 and k < 4: u.css('#bUndo'); pg.wait_for_timeout(200); k += 1
                r['undo_steps'], r['undo_exact'] = k, u.read(GRAPH) == g0
                for _ in range(k): u.css('#bRedo'); pg.wait_for_timeout(200)
                r['redo_exact'] = u.read(GRAPH) == g1; mine = {o['id'] for o in group('windows' if kind == 'windows' else 'repeat')}; B = {o['id']: o for o in T}; C = {o['id']: o for o in A}
                r['stay'] = sorted(set(B) & set(C)); r['gone'] = sorted(set(B) - set(C)); r['new'] = sorted(set(C) - set(B)); r['one_id_each'] = len({o['id'] for o in A}) == len(A)
                r['doors'] = [sum(bool(o['door']) for o in T), sum(bool(o['door']) for o in A)]; r['doors_that_changed'] = [i for i in r['stay'] if (B[i]['door'], (B[i]['drawn'] or {}).get('width_in')) != (C[i]['door'], (C[i]['drawn'] or {}).get('width_in'))]; r['others_same'] = [o for o in KEY(T) if o[0] not in mine and o[0] not in r['gone']] == [o for o in KEY(A) if o[0] not in mine and o[0] not in r['new']]
                r['marks'] = mark(); r['cut'] = cuts(); f = f'{name}-{len(R["steps"]) + 1}.json'; saved(u, f); u.p.context.close(); u = window(b); pg = u.p; opened(u, OUT / f); level(u, 0) if two else None; r['reopened_exact'] = u.read(GRAPH) == g1 and KEY(u.read(TABLE, False)) == KEY(A); r['errors'] = list(u.errors); r.pop('_g'); R['steps'].append(r); (OUT / f'{name}.door.json').write_text(json.dumps(R, indent=1))
                print(name, json.dumps({k: x for k, x in r.items() if k != 'table'}), flush=True); print('   ', ' '.join(f"{o['id']}@{o['left_in']}:{'D%g/%g/%+d' % (o['door']['width_in'], o['door']['head_in'], o['door']['swing']) if o['door'] else '-'}{'' if o['cut'] else ' NOT CUT'}" for o in A if o['host'] == wid), flush=True)
                if name == 'hotel' or kind != 'edit': ROW['e'] = next((o['id'] for o in A if o['id'] == ROW['e']), next(o['id'] for o in A if o['door']))
            pictures('after'); ifc('after'); R['errors'] = u.errors; (OUT / f'{name}.door.json').write_text(json.dumps(R, indent=1)); print(name, 'done')
        b.close()
finally: srv.terminate()
