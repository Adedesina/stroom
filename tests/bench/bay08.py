"""BAY-08: an edit to something else that moves an entrance along its wall: what is said before, and what it does.
Real mouse and keyboard only (user.py lint); reads only to compare. Counts every write of the project to the browser's storage. Works on copies in OUT.
  OUT=folder python tests/bench/bay08.py fixture                         test data, not a real building: offset, a wall at an angle, crossed by thin partitions, two openings in each space
  OUT=folder python tests/bench/bay08.py column NAME WHERE ANSWER TAG    WHERE: touch (its face on the opening's edge), miss (the same, but 1 in short of the wall), off (another space), other (on the middle of the first ordinary opening). ANSWER: move or keep
  OUT=folder python tests/bench/bay08.py count NAME N ANSWER TAG         that many, evenly spaced; keep: then 'Put them back where they stood'
On code from before there is no question, and ANSWER says nothing."""
import json, sys
from pathlib import Path
here = Path(__file__).parent; args = sys.argv; sys.argv = [args[0], 'none']
exec(compile((here / 'bay06.py').read_text().split("\ntry:\n")[0], str(here / 'bay06.py'), 'exec')); sys.argv = args
exec(compile('COUNT = ' + (here / 'bay03.py').read_text().split('COUNT = ')[1].split('def steps')[0], str(here / 'bay03.py'), 'exec'))
lint(__file__)
ASK = "[...document.querySelectorAll('#ask span, #ask button')].map(e => e.textContent)"
STORE = "JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('stroom.project')).sort())"
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window3(b); pg = u.p
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(200)
        def wall(): return u.state()['walls'][wid]
        def at(m, off=0):      # inches along the host, cells off it to the side the columns stand on
            w = wall(); L = math.hypot(w['x2'] - w['x1'], w['y2'] - w['y1']); d = ((w['x2'] - w['x1']) / L, (w['y2'] - w['y1']) / L); n = SIDE; return (w['x1'] + d[0] * m / 6 + n[0] * off, w['y1'] + d[1] * m / 6 + n[1] * off)
        def pick(m, sc=8): free(u); p = at(m); near(u, p, sc); u.click(*p); pg.wait_for_timeout(250)
        def table():
            s = u.state(); return [{'id': o['id'], 'mid_in': round((o['s'] + o['width'] / 2) * 6, 3), 'width_in': round(o['width'] * 6, 3), 'door': o.get('door') and {**{k: v for k, v in o['door'].items() if k != 'width'}, 'width_in': round(o['door']['width'] * 6, 3)}} for o in sorted(s['wins'].values(), key=lambda o: o['s']) if o['wall'] == wid]
        if args[1] == 'fixture':
            f = OUT / 'offset-walls.json'; p = json.loads(json.dumps(u.read('JSON.parse(' + DOC + ')'))); W = {'host': (150, 40, 30, 130, 10), 'a': (30, 130, 60, 170, 8), 'b': (60, 170, 180, 80, 8), 'c': (180, 80, 150, 40, 8), **{f'part{k}': (150 - .8 * k, 40 + .6 * k, 150 - .8 * k + 12, 40 + .6 * k + 16, 5) for k in (34, 74, 118)}}
            p['branches']['main']['ops'] = [{'t': 'batch', 'label': 'TEST DATA, not a real building', 'ops': [{'t': 'addWall', 'id': k, 'x1': a, 'y1': c, 'x2': d, 'y2': e, 'thick': t} for k, (a, c, d, e, t) in W.items()]}]; p['head'] = 1; f.write_text(json.dumps({'project': p}))
            u = window(b); pg = u.p; opened(u, f); wid = 'host'; SIDE = (.6, .8); pick(17 * 6); u.key('i'); pg.wait_for_timeout(700); u.css('[data-sh=rect]'); q = pg.locator('#evC').bounding_box(); g = q['y'] + q['height'] - 52; x = q['x'] + q['width'] * .4
            pg.mouse.move(x, g); pg.mouse.down(); pg.mouse.move(x + 20, g - 40, steps=4); pg.mouse.move(x + 35, g - 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
            for k, v in (('width', "4'6"), ('head', "8'"), ('sill', '0"')): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
            u.css('[data-k="2"]'); pg.wait_for_timeout(300); shut(); o = next(o for o in table() if 95 * 6 < o['mid_in'] < 116 * 6); pick(o['mid_in']); u.key('i'); pg.wait_for_timeout(700); u.css('#evDoor'); pg.wait_for_timeout(200)
            for k, v in (('dw', '36"'), ('dh', '84"')): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
            shut(); saved(u, 'offset.json'); print('offset', json.dumps(table()), u.errors); b.close(); raise SystemExit
        what, name, how, answer, T = args[1:6]; R = {'edit': what, 'name': name, 'how': how, 'answer': answer}; opened(u, OUT / f'{name}.json')
        s = u.state(); wid = 'host' if name == 'offset' else next(o['wall'] for o in s['wins'].values() if o.get('door') and s['walls'][o['wall']]['y1'] == s['walls'][o['wall']]['y2']); SIDE = (.6, .8) if name == 'offset' else (0, -1); thick, line = (5, "6'<306.8699") if name == 'offset' else (36, "2'<90")
        if what == 'column' and name != 'offset':
            pick(next(o for o in table() if o['door'])['mid_in']); u.key('i'); pg.wait_for_timeout(700)
            if pg.locator('[data-k="1"]:not(.on)').count(): u.css('[data-k="1"]')
            pg.wait_for_timeout(300); shut()
        def cut():      # what the engine cuts on each level, by opening
            d = []
            for i in range(len(levels(u))): level(u, i); d.append(u.read(SNAP)['cut'])
            level(u, 0); return d
        def snap():
            t = table(); c = cut(); return {'openings': t, 'doors': {o['id']: {'mid_in': o['mid_in'], 'cut': [v for l in c for k, v in l.items() if o['id'] in k.split(':')], **o['door']} for o in t if o['door']}, 'cut': c, 'steps': steps(u.read(DOC)), 'walls': len(u.state()['walls'])}
        def mark(): pg.wait_for_timeout(1500); return {'graph': u.read(GRAPH), 'doc': u.read(DOC), 'store': u.read(STORE), 'writes': u.read('window.__writes')}
        def same(a): z = mark(); return {'plan': z['graph'] == a['graph'], 'document_and_history': z['doc'] == a['doc'], 'stored': z['store'] == a['store'], 'writes': z['writes'] - a['writes'], 'question_left': u.read(ASK), 'preview_left': u.read('!!window.__rg.preview')}
        before = R['before'] = snap(); m0 = mark(); e = next(o for o in before['openings'] if o['door'])
        def edit():
            m = e['mid_in'] + e['width_in'] / 2 + thick / 2
            if how == 'off': O = before['openings']; m = min(((c['mid_in'] - a['mid_in'], (a['mid_in'] + c['mid_in']) / 2) for a, c in zip(O, O[1:]) if e not in (a, c)))[1]
            if how == 'other': m = next(o for o in before['openings'] if not o['door'])['mid_in']
            face = wall()['thick'] / 12; p = at(m, face + 1 / 6 if how == 'miss' else 0)
            u.key('w'); pg.fill('#dkT', str(thick)); pg.press('#dkT', 'Enter'); near(u, p, 9 if how != 'miss' else 30)
            if how == 'miss': pg.keyboard.down('Alt')
            u.click(*p)
            if how == 'miss': pg.keyboard.up('Alt')
            u.type(line); u.key('Enter'); pg.wait_for_timeout(400)
        def card(): c = pg.locator(f'[data-n="{how}"]'); c.scroll_into_view_if_needed(); return c.bounding_box()
        if what == 'column':
            edit(); R['asked'] = u.read(ASK); pg.screenshot(path=str(OUT / f'{T}-asked.png')); m1 = m0
            if R['asked']:
                R['while_asked'] = same(m0); R['while_asked'].pop('question_left'); u.key('Escape'); R['left'] = {'Escape': same(m0)}; shut()
                edit(); u.css('#ask button >> nth=0'); R['left']['button'] = same(m0); shut()
                m1 = mark(); edit(); R['answers'] = u.read(ASK)[1:]; u.css(f'#ask button >> nth={2 if answer == "keep" else 1}'); pg.wait_for_timeout(400)
            u.key('Escape')
            W0 = json.loads(m0['graph'])['w']; new = next((v for k, v in u.state()['walls'].items() if k not in W0), None)
            if new: h = wall(); L = math.hypot(h['x2'] - h['x1'], h['y2'] - h['y1']); off = lambda x, y: abs((x - h['x1']) * (h['y2'] - h['y1']) - (y - h['y1']) * (h['x2'] - h['x1'])) / L; al = lambda x, y: ((x - h['x1']) * (h['x2'] - h['x1']) + (y - h['y1']) * (h['y2'] - h['y1'])) / L; ends = [(new['x1'], new['y1']), (new['x2'], new['y2'])]; q = min(ends, key=lambda p: off(*p)); R['column'] = {'along_in': round(al(*q) * 6, 3), 'end_to_wall_face_in': round(off(*q) * 6 - h['thick'] / 2, 3), 'face_to_opening_edge_in': round(al(*q) * 6 - thick / 2 - e['mid_in'] - e['width_in'] / 2, 3)}
        else:
            pick(e['mid_in']); u.key('i'); pg.wait_for_timeout(700); q = card(); pg.mouse.move(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2, steps=3); pg.wait_for_timeout(600); R['shown_while_pointing'] = u.read("JSON.parse(document.querySelector('#evC').dataset.moves || 'null')"); pg.screenshot(path=str(OUT / f'{T}-asked.png'))
            R['while_asked'] = same(m0); u.key('Escape'); pg.mouse.move(700, 120); R['left'] = {'Escape': same(m0)}
            if not pg.locator('#evC').count(): pick(e['mid_in']); u.key('i'); pg.wait_for_timeout(700)
            m1 = mark(); q = card(); pg.mouse.click(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); pg.wait_for_timeout(300); R['asked'] = u.read(ASK); pg.mouse.move(700, 120); pg.wait_for_timeout(200); R['offered'] = pg.inner_text('#evWent') if pg.locator('#evWent').count() else ''; pg.screenshot(path=str(OUT / f'{T}-offered.png'))
            if answer == 'keep' and R['offered']: u.css('#evStay'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{T}-kept.png'))
        shut(); after = R['after'] = snap(); m2 = mark(); R['writes_when_kept'] = m2['writes'] - m1['writes']; g1 = m2['graph']; u.css('#bFit'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{T}-after.png'))
        R['entrances_moved_in'] = {i: round(v['mid_in'] - before['doors'][i]['mid_in'], 3) for i, v in after['doors'].items()}
        # the next edit: the first entrance opens the other way
        i = next(iter(after['doors'])); pick(after['doors'][i]['mid_in']); u.key('i'); pg.wait_for_timeout(700); u.css('#evSwing'); pg.wait_for_timeout(300); shut(); z = table(); R['next_edit'] = {'id': i, 'swing': [after['doors'][i]['swing'], next(o for o in z if o['id'] == i)['door']['swing']], 'the_rest_same': [{**o, 'door': o['id'] == i or o['door']} for o in z] == [{**o, 'door': o['id'] == i or o['door']} for o in after['openings']], 'asked': u.read(ASK)}
        u.css('#bUndo'); pg.wait_for_timeout(300); R['next_edit']['undone'] = u.read(GRAPH) == g1
        n = after['steps'][0][1] - before['steps'][0][1]; R['steps_added'] = n; [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['undo_is_before'] = u.read(GRAPH) == m0['graph']; [(u.css('#bRedo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['redo_is_after'] = u.read(GRAPH) == g1
        errs = list(u.errors); saved(u, f'{T}-b8.json'); u = window3(b); pg = u.p; opened(u, OUT / f'{T}-b8.json'); R['reopened_is_after'] = u.read(GRAPH) == g1
        for v in ('after', 'before'):
            if v == 'before': [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]
            for i in range(len(levels(u))):
                level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{v}-L{i + 1}'] = pg.inner_text('.ifc-lists')[:2000]
                with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{T}-{v}-L{i + 1}.ifc'); pg.wait_for_timeout(500)
                if pg.query_selector('#ifcDlg'): u.key('Escape')
            level(u, 0)
        R['errors'] = errs + u.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{T}.b8.json').write_text(json.dumps(R, indent=1)); D = lambda q: {k: [v['mid_in'], v['cut']] for k, v in q['doors'].items()}
        print(T, json.dumps({'asked': R['asked'], 'shown': R.get('shown_while_pointing'), 'offered': R.get('offered'), 'column': R.get('column'), 'doors': [D(before), D(after)], **{k: R.get(k) for k in ('while_asked', 'left', 'writes_when_kept', 'next_edit', 'steps_added', 'undo_is_before', 'redo_is_after', 'reopened_is_after', 'errors')}}), flush=True); b.close()
finally: srv.terminate()
