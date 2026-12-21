"""Repeat an opening in the five steps an architect takes: pick it, say how far, how many, look at the places and what is in the way, choose and confirm.
Real mouse and keyboard only (user.py lint); reads only to compare. Works on copies in OUT.
  OUT=folder python tests/bench/fit.py NAME N WAY TAG [FROM_IN TO_IN]    WAY: even near middle asked narrow, or best (whatever is offered first)
  CLEAR=file.clear-N.json   the clear spaces worked out by bay05_clear.py from raw coordinates: every opening is measured against them, not against Stroom
  -> OUT/TAG.fit.json, pictures, plan, IFC of every level"""
import json, os, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
GRAPH = "JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {} })"
STORE = "JSON.stringify(Object.entries(localStorage).filter(([k]) => /project|stroom/i.test(k)).sort())"
SHOWN = """() => ({ ways: [...document.querySelectorAll('[data-w]')].map(b => ({ k: b.dataset.w, on: b.getAttribute('aria-selected') === 'true', says: b.innerText.replace(/\\s*\\n\\s*/g, ' | ') })), cap: document.querySelector('#evCap')?.textContent, n: document.querySelector('#evNum')?.value, from: document.querySelector('#evFrom')?.value, to: document.querySelector('#evTo')?.value,
  trying: window.__rg.preview ? Object.values(window.__rg.preview.s.wins).filter(o => o.row).length : null })"""
def steps(doc):
    out = []
    def walk(x):
        if isinstance(x, dict):
            if 'branches' in x and 'head' in x and 'current' in x: out.append((len(x['branches'][x['current']]['ops']), x['head']))
            for v in x.values(): walk(v)
        elif isinstance(x, list):
            for v in x: walk(v)
    walk(json.loads(doc)); return out
name, N, way, T = argv[1], int(argv[2]), argv[3], argv[4]; ext = argv[5:7]; C = json.loads(Path(os.environ['CLEAR']).read_text()) if os.environ.get('CLEAR') else None
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p; R = {'name': name, 'n': N, 'way': way}; opened(u, OUT / f'{name}.json'); two = len(levels(u)) > 1
        s0 = u.state(); wid = next(o['wall'] for o in s0['wins'].values() if s0['walls'][o['wall']]['y1'] == s0['walls'][o['wall']]['y2'] or len(s0['wins']) == 1) if not os.environ.get('WALL') else os.environ['WALL']
        def table():
            s = u.state(); return [{'id': o['id'], 'left_in': round(o['s'] * 6, 3), 'width_in': round(o['width'] * 6, 3), 'door': o.get('door')} for o in sorted(s['wins'].values(), key=lambda o: o['s']) if o['wall'] == wid]
        def pick(o):
            free(u); w = u.state()['walls'][wid]; L = math.dist((w['x1'], w['y1']), (w['x2'], w['y2'])); t = (o['left_in'] + o['width_in'] / 2) / 6 / L; p = (w['x1'] + (w['x2'] - w['x1']) * t, w['y1'] + (w['y2'] - w['y1']) * t); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); return u.read('window.__rg.ui.sel')
        def elev(o): R.setdefault('picked', []).append([pick(o), o['id']]); u.key('i'); pg.wait_for_timeout(700)
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(200)
        def cuts():
            out = {}
            for i in range(len(levels(u))):
                level(u, i); v = u.read("Object.fromEntries((window.__rg.A.wins || []).map(w => [w.id, w.valid]))"); out[f'L{i + 1}'] = [next((x for k, x in v.items() if k == o['id'] or k.startswith('up:' + o['id'] + ':')), None) for o in T0]
            level(u, 0); return out
        def over(o):
            if not C: return None
            a, w = o['left_in'], o['width_in']; return round(w - max([0.0] + [max(0.0, min(a + w, q['to_in']) - max(a, q['from_in'])) for q in C['bays']]), 3)
        def ifc(tag):
            for i in range(len(levels(u))):
                level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{tag}-L{i + 1}'] = pg.inner_text('.ifc-lists')[:600]
                with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f'{T}-{tag}-L{i + 1}.ifc'); pg.wait_for_timeout(500)
                if pg.query_selector('#ifcDlg'): u.key('Escape')
            level(u, 0)
        def ask(n):      # steps 2 and 3: how far, how many
            for q, v in zip(('#evFrom', '#evTo'), ext): pg.fill(q, v); pg.press(q, 'Enter'); pg.wait_for_timeout(150)
            for _ in range(60):
                k = int(pg.input_value('#evNum'))
                if k == n: break
                u.css('#evLess' if k > n else '#evMore'); pg.wait_for_timeout(60)
            pg.wait_for_timeout(300)
        T0 = table(); before = R['before'] = {'openings': T0, 'cut': cuts(), 'overlap_in': [over(o) for o in T0], 'steps': steps(u.read(DOC))}; g0, doc0, st0 = u.read(GRAPH), u.read(DOC), u.read(STORE); first = next((o for o in T0 if o['door']), T0[0])
        elev(first); pg.screenshot(path=str(OUT / f'{T}-1-picked.png')); u.css('#evRep'); pg.wait_for_timeout(300); R['opens_with'] = u.read(SHOWN); ask(N); R['offered'] = u.read(SHOWN); pg.screenshot(path=str(OUT / f'{T}-2-places.png'))
        # every way offered is measured too, against the raw clear spaces: what its card says has to be true
        for x in R['offered']['ways']:
            u.css(f'[data-w="{x["k"]}"]'); pg.wait_for_timeout(150); q = u.read("([wid]) => { const p = window.__rg.preview; return p ? Object.values(p.s.wins).filter(o => o.wall === wid).map(o => ({ left_in: o.s * 6, width_in: o.width * 6 })).sort((a, b) => a.left_in - b.left_in) : null; }", [wid])
            if not next(z for z in u.read(SHOWN)['ways'] if z['k'] == x['k'])['on']: q = None      # it can't be chosen, and says why: nothing to measure
            x['left_in'] = q and [round(o['left_in'], 2) for o in q]
            if C and q: v = [over(o) for o in q]; ok = sum(z < 1e-2 for z in v); x['measured'] = [ok, max(v)]; x['card_true'] = f'{ok} of {N} clear' in x['says']
        pg.screenshot(path=str(OUT / f'{T}-2b-last-way.png'))
        R['ms_a_step'] = u.read("""() => new Promise((r) => { const t = performance.now(); document.querySelector('#evMore').click(); requestAnimationFrame(() => { const d = performance.now() - t; document.querySelector('#evLess').click(); r(Math.round(d)); }); })"""); pg.wait_for_timeout(200)
        u.css('#evNot'); pg.wait_for_timeout(300); R['cancelled'] = {'plan_same': u.read(GRAPH) == g0, 'document_same': u.read(DOC) == doc0, 'storage_same': u.read(STORE) == st0, 'preview_gone': u.read('!window.__rg.preview')}
        u.css('#evRep'); pg.wait_for_timeout(200); ask(N); w = way if way != 'best' else R['offered']['ways'][0]['k']; u.css(f'[data-w="{w}"]'); pg.wait_for_timeout(300); R['chose'] = next(x for x in u.read(SHOWN)['ways'] if x['on']); pg.screenshot(path=str(OUT / f'{T}-3-chosen.png'))
        R['while_choosing'] = {'plan_same': u.read(GRAPH) == g0, 'document_same': u.read(DOC) == doc0, 'storage_same': u.read(STORE) == st0}
        u.css('#evUse'); pg.wait_for_timeout(500); R['asked'] = pg.inner_text('#ask') if pg.locator('#ask').count() and pg.locator('#ask').is_visible() else ''; pg.screenshot(path=str(OUT / f'{T}-4-kept.png')); shut(); T0 = table(); g1 = u.read(GRAPH)
        after = R['after'] = {'openings': T0, 'cut': cuts(), 'overlap_in': [over(o) for o in T0], 'steps': steps(u.read(DOC)), 'errors': list(u.errors)}
        D = lambda t: {o['id']: o['door'] for o in t if o['door']}; R['entrances_same'] = D(before['openings']) == D(T0); R['entrances_went_in'] = {o['id']: round(o['left_in'] - next(p['left_in'] for p in before['openings'] if p['id'] == o['id']), 3) for o in T0 if o['id'] in D(before['openings'])}
        n = after['steps'][0][1] - before['steps'][0][1]; R['steps_added'] = n; [(u.css('#bUndo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['undo_is_before'] = u.read(GRAPH) == g0; [(u.css('#bRedo'), pg.wait_for_timeout(200)) for _ in range(n)]; R['redo_is_after'] = u.read(GRAPH) == g1
        # the next edit: the count again, from the same window, then back
        elev(T0[0]); u.css('#evRep'); pg.wait_for_timeout(250); R['opens_again_with'] = u.read(SHOWN)
        u.css('#evLess' if N > 1 else '#evMore'); pg.wait_for_timeout(250); u.css('#evUse'); pg.wait_for_timeout(400)
        if pg.locator('#ask').count() and pg.locator('#ask').is_visible(): R['next_asked'] = pg.inner_text('#ask'); u.css('#ask button >> nth=1'); pg.wait_for_timeout(300)
        shut(); R['next_edit'] = {'openings': len(table()), 'want': N - 1 if N > 1 else 2}; u.css('#bUndo'); pg.wait_for_timeout(250); R['next_edit']['undone'] = u.read(GRAPH) == g1
        saved(u, f'{T}-after.json'); u = window(b); pg = u.p; opened(u, OUT / f'{T}-after.json'); R['reopened_is_after'] = u.read(GRAPH) == g1; ifc('after'); u.css('#bFit'); pg.wait_for_timeout(400); pg.screenshot(path=str(OUT / f'{T}-5-plan.png'))
        u.css('#b3d'); pg.wait_for_timeout(1500)
        if two: u.css('text=Whole building'); pg.wait_for_timeout(1500)
        pg.screenshot(path=str(OUT / f'{T}-6-3d.png')); R['errors'] = u.errors + after['errors']; R['blocked'] = sorted(set(blocked)); (OUT / f'{T}.fit.json').write_text(json.dumps(R, indent=1))
        print(T, json.dumps({'cap': R['offered']['cap'], 'ways': [[x['k'], x['says'], x.get('measured'), x.get('card_true')] for x in R['offered']['ways']], 'chose': R['chose']['k'], 'left_in': [o['left_in'] for o in T0], 'cut': {k: f"{sum(v is True for v in v)}/{len(v)}" for k, v in after['cut'].items()}, 'was_cut': {k: f"{sum(v is True for v in v)}/{len(v)}" for k, v in before['cut'].items()}, 'worst_overlap_in': max([x for x in after['overlap_in'] if x is not None], default=None),
            **{k: R.get(k) for k in ('cancelled', 'while_choosing', 'asked', 'entrances_same', 'entrances_went_in', 'steps_added', 'undo_is_before', 'redo_is_after', 'next_edit', 'next_asked', 'reopened_is_after', 'ms_a_step', 'errors')}}), flush=True)
        b.close()
finally: srv.terminate()
