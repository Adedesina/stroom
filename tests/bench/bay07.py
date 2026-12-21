"""BAY-07: an edit to something else (a column, a wall, the number in a row) that would take an entrance away or put it in another opening.
Real mouse and keyboard only (user.py lint); reads only to compare. Counts every write of the project to the browser's storage. Works on copies in OUT.
  OUT=folder python tests/bench/bay07.py column NAME WHERE TAG   WHERE: on (on the entrance), touch (its face on the opening's edge), off (outside its space)
  OUT=folder python tests/bench/bay07.py count NAME N TAG        that many, evenly spaced
On code from before there is no question: then only what the edit did is recorded."""
import json, sys
from pathlib import Path
here = Path(__file__).parent; args = sys.argv; sys.argv = [args[0], 'none']
exec(compile((here / 'bay06.py').read_text().split("\ntry:\n")[0], str(here / 'bay06.py'), 'exec')); sys.argv = args
exec(compile('COUNT = ' + (here / 'bay03.py').read_text().split('COUNT = ')[1].split('def steps')[0], str(here / 'bay03.py'), 'exec'))
lint(__file__)
ASK = "(e => e ? e.querySelector('span').textContent : '')(document.querySelector('#ask'))"
STORE = "JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('stroom.project')).sort())"
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window3(b); pg = u.p
        what, name, how, T = args[1:5]; R = {'edit': what, 'name': name, 'how': how}; opened(u, OUT / f'{name}.json')
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(200)
        def table(wid):
            s = u.state(); return [{'id': o['id'], 'mid_in': round((o['s'] + o['width'] / 2) * 6, 3), 'width_in': round(o['width'] * 6, 3), 'door': o.get('door') and {**{k: v for k, v in o['door'].items() if k != 'width'}, 'width_in': round(o['door']['width'] * 6, 3)}} for o in sorted(s['wins'].values(), key=lambda o: o['s']) if o['wall'] == wid]
        s = u.state(); wid = next(o['wall'] for o in s['wins'].values() if o.get('door') and s['walls'][o['wall']]['y1'] == s['walls'][o['wall']]['y2']); w = s['walls'][wid]; sg = 1 if w['x2'] > w['x1'] else -1
        def pick(m): free(u); p = (w['x1'] + sg * m / 6, w['y1']); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250)
        if what == 'column':
            pick(next(o for o in table(wid) if o['door'])['mid_in']); u.key('i'); pg.wait_for_timeout(700)
            if pg.locator('[data-k="1"]:not(.on)').count(): u.css('[data-k="1"]')
            pg.wait_for_timeout(300); shut()
        def snap():
            t = table(wid); return {'openings': t, 'doors': {o['id']: {'mid_in': o['mid_in'], **o['door']} for o in t if o['door']}, 'steps': steps(u.read(DOC)), 'walls': len(u.state()['walls'])}
        def mark(): pg.wait_for_timeout(1500); return {'graph': u.read(GRAPH), 'doc': u.read(DOC), 'store': u.read(STORE), 'writes': u.read('window.__writes')}
        def same(a): z = mark(); return {'plan': z['graph'] == a['graph'], 'document_and_history': z['doc'] == a['doc'], 'stored': z['store'] == a['store'], 'writes': z['writes'] - a['writes'], 'question_left': u.read(ASK), 'preview_left': u.read('!!window.__rg.preview')}
        before = R['before'] = snap(); e = next(o for o in before['openings'] if o['door']); m0 = mark()
        def edit(end=True):
            """the edit itself, as a person makes it"""
            if what == 'count':
                pick(next(o for o in table(wid) if o['door'])['mid_in']); u.key('i'); pg.wait_for_timeout(700); c = pg.locator(f'[data-n="{how}"]'); c.scroll_into_view_if_needed(); q = c.bounding_box(); pg.mouse.click(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); pg.wait_for_timeout(300)
            else:
                t = 36 / 12; x = {'on': e['mid_in'] / 6, 'touch': (e['mid_in'] + e['width_in'] / 2) / 6 + t, 'off': OFF}[how] if how != 'off' else OFF
                u.key('w'); pg.fill('#dkT', '36'); pg.press('#dkT', 'Enter'); near(u, (w['x1'] + sg * x, w['y1']), 9); start(x); u.type("2'<90"); u.key('Enter'); pg.wait_for_timeout(300)
        # 'off': in the middle of the widest solid stretch that is not the entrance's space
        O = before['openings']; gaps = [((a['mid_in'] + a['width_in'] / 2 + c['mid_in'] - c['width_in'] / 2) / 12, c['mid_in'] - a['mid_in']) for a, c in zip(O, O[1:]) if e not in (a, c)]; OFF = min(gaps, key=lambda g: g[1])[0] if gaps else None
        def start(x):      # the wall tool's first click, at an exact place: from the wall's own end, a typed length along it is not offered, so click as near as the screen allows
            u.click(w['x1'] + sg * x, w['y1'])
        edit(); R['asked'] = u.read(ASK); pg.screenshot(path=str(OUT / f'{T}-asked.png'))
        if R['asked']:
            R['while_asked'] = same(m0); R['while_asked'].pop('question_left')
            R['left'] = {}; u.key('Escape'); R['left']['Escape'] = same(m0); shut()
            m1 = mark(); edit(); u.css('#ask button >> nth=0'); R['left']['button'] = same(m1); R['left']['button']['plan'] = u.read(GRAPH) == m0['graph']; shut()
            m1 = mark(); edit(); u.css('#ask button >> nth=1'); pg.wait_for_timeout(400)
        u.key('Escape'); shut(); after = R['after'] = snap(); m2 = mark(); R['writes_when_kept'] = m2['writes'] - (m1 if R['asked'] else m0)['writes']; g1 = m2['graph']; u.css('#bFit'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{T}-after.png'))
        if after['doors']:      # the next edit: the first entrance opens the other way
            i = next(iter(after['doors'])); pick(after['doors'][i]['mid_in']); u.key('i'); pg.wait_for_timeout(700); u.css('#evSwing'); pg.wait_for_timeout(300); shut(); z = snap(); R['next_edit'] = {'id': i, 'swing': [after['doors'][i]['swing'], z['doors'][i]['swing']], 'the_rest_same': [o for o in z['openings'] if o['id'] != i] == [o for o in after['openings'] if o['id'] != i], 'asked': u.read(ASK)}
            u.css('#bUndo'); pg.wait_for_timeout(300); R['next_edit']['undone'] = u.read(GRAPH) == g1
        n = after['steps'][0][1] - before['steps'][0][1]; R['steps_added'] = n; [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['undo_is_before'] = u.read(GRAPH) == m0['graph']; [(u.css('#bRedo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['redo_is_after'] = u.read(GRAPH) == g1
        errs = list(u.errors); saved(u, f'{T}-b7.json'); u = window3(b); pg = u.p; opened(u, OUT / f'{T}-b7.json'); R['reopened_is_after'] = u.read(GRAPH) == g1; R['errors'] = errs + u.errors; R['blocked'] = sorted(set(blocked))
        for v in ('before', 'after'):
            if v == 'before': [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]
            for i in range(len(levels(u))):
                level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{v}-L{i + 1}'] = pg.inner_text('.ifc-lists')[:2000]
                with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{T}-{v}-L{i + 1}.ifc'); pg.wait_for_timeout(500)
                if pg.query_selector('#ifcDlg'): u.key('Escape')
            level(u, 0)
            if v == 'before': [(u.css('#bRedo'), pg.wait_for_timeout(200)) for _ in range(n)]
        (OUT / f'{T}.b7.json').write_text(json.dumps(R, indent=1)); D = lambda q: {k: v['mid_in'] for k, v in q['doors'].items()}
        print(T, json.dumps({'asked': R['asked'], 'doors': [D(before), D(after)], **{k: R.get(k) for k in ('while_asked', 'left', 'writes_when_kept', 'next_edit', 'steps_added', 'undo_is_before', 'redo_is_after', 'reopened_is_after', 'errors')}}), flush=True)
        b.close()
finally: srv.terminate()
