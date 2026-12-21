"""BAY-06: a row of openings goes to another arrangement: what happens to the ids and the entrances in it.
Real mouse and keyboard only (user.py lint); reads only to compare. Works on copies in OUT.
  OUT=folder python tests/bench/bay06.py fixtures [NAME ...]   test data, not real buildings: uneven, narrow, snug, single
  OUT=folder python tests/bench/bay06.py run NAME CARD TAG     CARD: k1 k2 k3 (so many between columns) or n8 (that many, evenly); -> OUT/TAG.b6.json, pictures, IFC
  OUT=folder python tests/bench/bay06.py host NAME TAG         after the card 'one between': a column drawn in the entrance's space; then the wall deleted"""
import json, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
GRAPH = "JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {} })"
TOAST = "(e => e && e.classList.contains('show') ? e.textContent : '')(document.querySelector('#toast'))"
def steps(doc):
    out = []
    def walk(x):
        if isinstance(x, dict):
            if 'branches' in x and 'head' in x and 'current' in x: out.append((len(x['branches'][x['current']]['ops']), x['head']))
            for v in x.values(): walk(v)
        elif isinstance(x, list):
            for v in x: walk(v)
    walk(json.loads(doc)); return out
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        def host():      # the straight wall whose openings are worked on: the one with an entrance in it
            s = u.state(); return next(o['wall'] for o in s['wins'].values() if o.get('door') and s['walls'][o['wall']]['y1'] == s['walls'][o['wall']]['y2'])
        def table(wid):
            s = u.state(); return [{'id': o['id'], 's_in': round(o['s'] * 6, 3), 'mid_in': round((o['s'] + o['width'] / 2) * 6, 3), 'width_in': round(o['width'] * 6, 3), 'door': o.get('door') and {**{k: v for k, v in o['door'].items() if k != 'width'}, 'width_in': round(o['door']['width'] * 6, 3)}}
                for o in sorted(s['wins'].values(), key=lambda o: o['s']) if o['wall'] == wid]
        def pick(o, wid):
            free(u); w = u.state()['walls'][wid]; sg = 1 if w['x2'] > w['x1'] else -1; p = (w['x1'] + sg * o['mid_in'] / 6, w['y1']); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); return u.read('window.__rg.ui.sel')
        def elev(o, wid): pick(o, wid); u.key('i'); pg.wait_for_timeout(800)
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(200)
        def ifc(tag):
            for i in range(len(levels(u))):
                level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{tag}-L{i + 1}'] = pg.inner_text('.ifc-lists')[:2000]
                with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{T}-{tag}-L{i + 1}.ifc'); pg.wait_for_timeout(600)
                if pg.query_selector('#ifcDlg'): u.key('Escape')
            level(u, 0)
        def plan(tag): u.css('#bFit'); pg.wait_for_timeout(500); pg.screenshot(path=str(OUT / f'{T}-{tag}-plan.png'))
        def solid(tag):
            u.css('#b3d'); pg.wait_for_timeout(1500)
            if len(levels(u)) > 1: u.css('text=Whole building'); pg.wait_for_timeout(1500)
            pg.screenshot(path=str(OUT / f'{T}-{tag}-3d.png')); u.css('#b3d'); pg.wait_for_timeout(400)
        def snap(wid): return {'openings': table(wid), 'doors': sum(1 for o in table(wid) if o['door']), 'doors_that_open': u.read("(window.__rg.A.doors || []).filter(d => d.inside && d.valid).length"), 'steps': steps(u.read(DOC))}
        if argv[1] == 'fixtures':
            blank = u.read('JSON.parse(' + DOC + ')'); hall = {'front': (0, 60, 160, 60, 8), 'left': (0, 0, 0, 60, 8), 'right': (160, 60, 160, 0, 8), 'back': (160, 0, 0, 0, 8)}
            # uneven: five spaces of different widths, six openings, the entrance in the 5th, which shares its space with the 4th. narrow: the entrance stands in a space less wide than its opening
            for name, piers, n, e in (('uneven', (24, 62, 84, 131), 6, 4), ('narrow', (53, 66, 100, 130), 4, 1), ('snug', (24, 62, 84, 131), 6, 1), ('single', (50, 110), 0, 0)):
                if argv[2:] and name not in argv[2:]: continue
                p = json.loads(json.dumps(blank)); W = {**hall, **{f'pier{x}': (x, 60, x, 64, 36) for x in piers}}
                p['branches']['main']['ops'] = [{'t': 'batch', 'label': 'TEST DATA, not a real building', 'ops': [{'t': 'addWall', 'id': k, 'x1': a, 'y1': c, 'x2': d, 'y2': f, 'thick': t} for k, (a, c, d, f, t) in W.items()]}]; p['head'] = 1
                f = OUT / f'{name}-walls.json'; f.write_text(json.dumps({'project': p})); u = window(b); pg = u.p; opened(u, f)
                near(u, (15, 60), 8); u.click(15, 60); u.css('#wElev'); pg.wait_for_timeout(400); u.css('[data-sh=rect]'); q = pg.locator('#evC').bounding_box(); g = q['y'] + q['height'] - 52
                x0 = q['x'] + (q['width'] * .3 if name == 'single' else 330); pg.mouse.move(x0, g); pg.mouse.down(); pg.mouse.move(x0 + 30, g - 40, steps=4); pg.mouse.move(x0 + 55, g - 80, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
                for k, v in (('width', "7'"), ('head', "8'"), ('sill', '0"')): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
                if n: u.css(f'[data-n="{n}"]'); pg.wait_for_timeout(300)
                shut(); s = u.state(); o = sorted((o for o in s['wins'].values()), key=lambda o: o['s'])[e]; pick({'mid_in': (o['s'] + o['width'] / 2) * 6}, 'front'); u.key('i'); pg.wait_for_timeout(700)
                u.css('#evDoor'); pg.wait_for_timeout(200)
                for k, v in (('dw', '40"'), ('dh', '86"')): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(150)
                u.css('#evSwing'); pg.wait_for_timeout(150); shut(); print(name, json.dumps(table('front')), u.errors); saved(u, f'{name}.json')
        elif argv[1] == 'run':
            name, card, T = argv[2:5]; sel = f'[data-{card[0]}="{card[1:]}"]'; R = {'name': name, 'card': card}; opened(u, OUT / f'{name}.json'); wid = host(); R['wall'] = wid
            before = R['before'] = snap(wid); g0 = u.read(GRAPH); doc0 = u.read(DOC); plan('before'); ifc('before'); e0 = next(o for o in before['openings'] if o['door'])
            elev(e0, wid); R['picked'] = u.read('window.__rg.ui.sel'); R['cards'] = u.read("[...document.querySelectorAll('.ev-list button')].map(b => ({ card: b.dataset.k ? 'k' + b.dataset.k : 'n' + b.dataset.n, off: b.getAttribute('aria-disabled') === 'true' }))"); k = pg.locator(sel); k.scroll_into_view_if_needed(); R['card_says'] = k.get_attribute('title'); pg.screenshot(path=str(OUT / f'{T}-elev-before.png'))
            # cancel: pointed at, then Esc
            pg.hover(sel); pg.wait_for_timeout(500); R['trying'] = u.read('!!window.__rg.preview'); u.key('Escape'); pg.mouse.move(700, 120); pg.wait_for_timeout(400)
            R['cancel'] = {'graph_same': u.read(GRAPH) == g0, 'document_same': u.read(DOC) == doc0}
            if not pg.locator('#evX').count() or not pg.locator(sel).count(): shut(); elev(e0, wid)
            pg.locator(sel).scroll_into_view_if_needed(); q = pg.locator(sel).bounding_box(); pg.mouse.click(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); pg.wait_for_timeout(250); R['says'] = u.read(TOAST); pg.mouse.move(700, 120); pg.wait_for_timeout(500); R['picked_after'] = u.read('window.__rg.ui.sel'); pg.screenshot(path=str(OUT / f'{T}-elev-after.png'))
            after = R['after'] = snap(wid); g1 = u.read(GRAPH); R['changed'] = g1 != g0; R['history_same'] = after['steps'] == before['steps']; R['document_same'] = u.read(DOC) == doc0
            ids = lambda q: [o['id'] for o in q['openings']]; D = lambda q: {o['id']: o['door'] for o in q['openings'] if o['door']}; m0 = {o['id']: o['mid_in'] for o in before['openings']}
            R['kept_ids'] = [i for i in ids(after) if i in ids(before)]; R['gone_ids'] = [i for i in ids(before) if i not in ids(after)]; R['new_ids'] = [i for i in ids(after) if i not in ids(before)]; R['doors_same_id_and_values'] = D(before) == D(after)
            R['moved_in'] = {o['id']: round(o['mid_in'] - m0[o['id']], 3) for o in after['openings'] if o['id'] in m0}; shut(); plan('after')
            if R['changed'] and D(after):      # the next edit: turn the first entrance, in the elevation; nothing else changes
                e1 = next(o for o in after['openings'] if o['door']); elev(e1, wid); u.css('#evSwing'); pg.wait_for_timeout(300); shut(); t = table(wid)
                R['next_edit'] = {'id': e1['id'], 'swing': [e1['door']['swing'], next(o for o in t if o['id'] == e1['id'])['door']['swing']], 'the_rest_same': [o for o in t if o['id'] != e1['id']] == [o for o in after['openings'] if o['id'] != e1['id']]}
                R['next_edit']['its_place_same'] = {k: v for k, v in next(o for o in t if o['id'] == e1['id']).items() if k != 'door'} == {k: v for k, v in e1.items() if k != 'door'}
                u.css('#bUndo'); pg.wait_for_timeout(300); R['next_edit']['undone'] = u.read(GRAPH) == g1
            if R['changed']:
                n = steps(u.read(DOC))[0][1] - before['steps'][0][1]; [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['undo_is_before'] = u.read(GRAPH) == g0
                [(u.css('#bRedo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['redo_is_after'] = u.read(GRAPH) == g1
            saved(u, f'{T}-b6.json'); u2 = window(b); u, pg = u2, u2.p; opened(u, OUT / f'{T}-b6.json'); R['reopened_is_after'] = u.read(GRAPH) == g1; R['reopened'] = snap(wid); ifc('after'); solid('after'); R['errors'] = u.errors; R['blocked'] = sorted(set(blocked))
            (OUT / f'{T}.b6.json').write_text(json.dumps(R, indent=1))
            print(T, json.dumps({k: R.get(k) for k in ('card', 'changed', 'says', 'history_same', 'document_same', 'kept_ids', 'gone_ids', 'new_ids', 'doors_same_id_and_values', 'moved_in', 'cancel', 'next_edit', 'undo_is_before', 'redo_is_after', 'reopened_is_after', 'errors')}), before['doors'], '->', after['doors'], flush=True)
        elif argv[1] == 'host':
            name, T = argv[2:4]; R = {'name': name}; opened(u, OUT / f'{name}.json'); wid = host(); e = next(o for o in table(wid) if o['door']); R['start'] = snap(wid); elev(e, wid); u.css('[data-k="1"]'); pg.wait_for_timeout(400); shut(); R['one_between'] = snap(wid); g = u.read(GRAPH)
            e = next((o for o in table(wid) if o['door']), None) or e; w = u.state()['walls'][wid]; x = w['x1'] + e['mid_in'] / 6
            u.key('w'); pg.fill('#dkT', '36'); pg.press('#dkT', 'Enter'); near(u, (x, 60), 9); u.click(x, 60); u.type("2'<90"); u.key('Enter'); pg.wait_for_timeout(150); R['column_says'] = u.read(TOAST); pg.screenshot(path=str(OUT / f'{T}-column.png')); u.key('Escape'); free(u)
            R['column'] = snap(wid); n = steps(u.read(DOC))[0][1] - R['one_between']['steps'][0][1]; [(u.css('#bUndo'), pg.wait_for_timeout(250)) for _ in range(n)]; R['column_undone'] = u.read(GRAPH) == g
            pg.wait_for_timeout(3200)      # until the last message is gone
            free(u); near(u, (2.5, 60), 8); u.click(2.5, 60); pg.wait_for_timeout(200); R['wall_picked'] = u.read('window.__rg.ui.sel'); u.key('Delete'); pg.wait_for_timeout(300); R['wall_says'] = u.read(TOAST); s = u.state(); R['wall_deleted'] = {'wall': wid in s['walls'], 'openings': len(s['wins']), 'rows': len(s.get('rows') or {}), 'errors': list(u.errors)}
            u.css('#bUndo'); pg.wait_for_timeout(300); R['wall_undone'] = u.read(GRAPH) == g; R['errors'] = u.errors; (OUT / f'{T}.host.json').write_text(json.dumps(R, indent=1)); print(T, json.dumps({k: v for k, v in R.items() if k not in ('start',)}), flush=True)
        b.close()
finally: srv.terminate()
