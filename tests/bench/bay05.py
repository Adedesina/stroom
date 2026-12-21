"""BAY-05: put a row's openings where they really clear everything, by hand, and check the edit, a cancel, undo, redo, reopen, 3D and IFC.
Real mouse and keyboard only (user.py lint); reads only to compare. Evidence only.
  OUT=folder python tests/bench/bay05.py NAME MODE N
    NAME   OUT/NAME.json, its straight row, and OUT/NAME.clear-N.json from bay05_clear.py (the real clear spans, face to face, every level)
    MODE   chosen: Stroom's 'one between each two columns', let the row go, delete any in a span too narrow, centre each in its span
           equal:  let the row go, delete or duplicate to N, then move each to an equal spacing that clears everything, by its distance field
The positions are worked out here from the clear spans; Stroom is only used through its own controls to put them there."""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
CI = 6.0
HOST = """([wid]) => { const s = window.__rg.state; return { wins: Object.values(s.wins).filter(o => o.wall === wid).map(o => ({ id: o.id, s: o.s, width: o.width, row: o.row || null })).sort((a, b) => a.s - b.s),
  doors: Object.values(s.doors).filter(o => o.wall === wid).map(o => ({ id: o.id, s: o.s, width: o.width, inside: o.inside || null })) }; }"""
STRETCH = """async ([wid, id]) => { const O = await import('/src/openings.js'), s = window.__rg.state, o = s.wins[id]; return O.stretches(s, wid, id).find(([a, b]) => o.s >= a - 1e-6 && o.s + o.width <= b + 1e-6) || null; }"""
BARE = """async ([wid]) => { const O = await import('/src/openings.js'), s = JSON.parse(JSON.stringify(window.__rg.state));
  for (const k of Object.keys(s.wins)) if (s.wins[k].wall === wid) delete s.wins[k]; for (const k of Object.keys(s.doors)) if (s.doors[k].wall === wid) delete s.doors[k]; return O.stretches(s, wid); }"""
CUT = """() => { const A = window.__rg.A; return { cut: Object.fromEntries((A.wins || []).filter(w => !w.virtual).map(w => [w.id, w.valid])), inside: (A.doors || []).filter(d => d.inside).map(d => [d.id, d.inside, d.valid]), red: A.counts.geometry }; }"""
GRAPH = "JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {} })"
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
        name, mode, N = argv[1], argv[2], int(argv[3]); C = json.loads((OUT / f'{name}.clear-{N}.json').read_text()); W = C['width_in']
        fit = [(x['from_in'], x['to_in']) for x in C['bays'] if x['fits']]; allb = [(x['from_in'], x['to_in']) for x in C['bays']]
        R = {'name': name, 'mode': mode, 'n': N, 'width_in': W, 'clear_spans_in': allb}; opened(u, OUT / f'{name}.json'); two = len(levels(u)) > 1
        def overlap(a): return round(W - max([0.0] + [max(0.0, min(a + W, q) - max(a, p)) for p, q in allb]), 4)
        def margin(a): return max([-1e9] + [min(a - p, q - W - a) for p, q in fit])
        s0 = u.state(); rid = next(r['id'] for r in s0['rows'].values() if (lambda w: w['y1'] == w['y2'])(s0['walls'][r['wall']])); wid = s0['rows'][rid]['wall']; w0 = s0['walls'][wid]; sg = 1 if w0['x2'] > w0['x1'] else -1
        def at(scell): return (w0['x1'] + sg * scell, w0['y1'])
        def pick(o, f=0.15):
            free(u); p = at(o['s'] + o['width'] * f); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); return u.read('window.__rg.ui.sel')
        def enter():
            o = next(o for o in u.read(HOST, [wid])['wins'] if o['row']); pick(o, .5); u.key('i'); pg.wait_for_timeout(800)
        def M(t):
            pg.wait_for_timeout(500); h = u.read(HOST, [wid]); c = u.read(CUT); r = {'openings': [[o['id'], round(o['s'] * CI, 3), round(o['width'] * CI, 3)] for o in h['wins']],
                 'engine_cut_L1': [c['cut'].get(o['id']) for o in h['wins']], 'real_overlap_in': [overlap(o['s'] * CI) for o in h['wins']],
                 'doors_in_openings': c['inside'], 'geometry_marks': c['red'], 'steps': steps(u.read(DOC))}
            if two:
                if pg.locator('#evX').count(): u.css('#evX')
                free(u); level(u, 1); c2 = u.read("Object.fromEntries((window.__rg.A.wins || []).map(w => [w.id, w.valid]))"); level(u, 0); r['engine_cut_L2'] = [next((v for k2, v in c2.items() if k2.startswith('up:' + o['id'] + ':')), None) for o in h['wins']]
            r['all_clear'] = all(v <= 1e-6 for v in r['real_overlap_in']); r['engine_all_cut'] = all(r['engine_cut_L1']) and all(r.get('engine_cut_L2', [True]))
            R[t] = r; print(t, json.dumps({k: r[k] for k in r if k != 'openings'})[:600], flush=True); return r
        before = M('1 before'); g_before = u.read(GRAPH); st_before = before['steps']
        # 1. Stroom's own controls: one between each two columns (chosen), then let the row go
        enter()
        if mode == 'chosen':      # Stroom's own one-in-each-space, tried (pointed at) and not kept: what it would give
            k = pg.locator('[data-k="1"]'); R['one_between_offered'] = k.count() > 0
            if k.count():
                k.scroll_into_view_if_needed(); pg.hover('[data-k="1"]'); pg.wait_for_timeout(500)
                pv = u.read("(() => { const g = window.__rg, s = g.preview.s, A = g.preview.A; return { wins: Object.values(s.wins).filter(o => o.wall === '%s').map(o => [o.id, o.s, o.width]).sort((a, b) => a[1] - b[1]), cut: Object.fromEntries(A.wins.filter(w => !w.virtual).map(w => [w.id, w.valid])), inside: (A.doors || []).filter(d => d.inside).length }; })()" % wid)
                R['2 one between each two columns, tried'] = {'openings': [[i, round(s * CI, 3), round(w2 * CI, 3)] for i, s, w2 in pv['wins']], 'engine_cut_L1': [pv['cut'].get(i) for i, _, _ in pv['wins']], 'real_overlap_in': [overlap(s * CI) for _, s, _ in pv['wins']], 'doors_in_openings': pv['inside']}
                print('2 tried', R['2 one between each two columns, tried'], flush=True); u.key('Escape'); pg.mouse.move(700, 120); pg.wait_for_timeout(300); R['2 tried, then Esc: nothing kept'] = u.read(GRAPH) == g_before
                ent = u.read("(() => { const s = window.__rg.state, A = window.__rg.A; return (A.doors || []).filter(d => d.inside && s.wins[d.inside]).map(d => { const w = s.wins[d.inside], r = s.rows && w.row && s.rows[w.row], own = r && r.own && r.own[w.i]; return { win: w.id, mid: w.s + w.width / 2, door: (own && own.door) || w.door || null }; }); })()")
                R['entrances_before'] = ent; enter(); u.css('[data-k="1"]'); pg.mouse.move(700, 120); pg.wait_for_timeout(400); M('2b one between each two columns, kept'); enter()
        u.css('#evFreeRow'); pg.wait_for_timeout(300); u.css('#evX'); free(u); M('3 row let go')
        bare = [(a * CI, b2 * CI) for a, b2 in u.read(BARE, [wid])]; R['engine_stretches_L1_bare_in'] = bare
        def sidx(a): return next((i for i, (p, q) in enumerate(bare) if a >= p - 1e-6 and a + W <= q + 1e-6), None)
        def cnt(xs): c = [0] * len(bare); [c.__setitem__(sidx(x), c[sidx(x)] + 1) for x in xs]; return c
        def witness(cur=None, need=None):
            """equal spacing: the left edges x, x+p, ... that clear everything; with the fewest openings to add or delete in Stroom's stretches, then the most room"""
            D0, D1 = C['wall_from_in'], C['wall_to_in']; best = None; p = W
            while p <= (D1 - D0 - W) / max(1, N - 1) + 1e-9:
                x = D0
                while x + (N - 1) * p + W <= D1 + 1e-9:
                    xs = [x + k * p for k in range(N)]; m = min(margin(a) for a in xs)
                    if m >= 0 and all(sidx(a) is not None for a in xs):
                        c = cnt(xs); e = sum(abs(a - b2) for a, b2 in zip(c, cur)) if cur else 0
                        if (need is None or c == need) and (best is None or (e, -m) < (best[3], -best[0])): best = (m, xs, p, e)
                    x += 0.5
                p += 0.5
            return best
        h = u.read(HOST, [wid])['wins']
        if mode == 'chosen':
            keep, gone = {}, []
            for o in h:
                c = (o['s'] + o['width'] / 2) * CI; j = next((i for i, (p, q) in enumerate(fit) if p <= c <= q), None)
                (gone.append(o) if j is None or j in keep else keep.__setitem__(j, o))
            while len(keep) > N: gone.append(keep.pop(max(keep)))
            def ongrid(p, q):      # Stroom puts an opening on 2 in steps from the face where its clear stretch starts: the step nearest the middle of [p, q - W]
                g = next(a for a, b2 in bare if a <= p + 1e-6 and q <= b2 + 1e-6); k = round(((p + q - W) / 2 - g) / 2); c = [g + 2 * m for m in (k - 1, k, k + 1) if p - 1e-6 <= g + 2 * m <= q - W + 1e-6]
                return min(c, key=lambda v: abs(v - (p + q - W) / 2)) if c else (p + q - W) / 2
            targets = {o['id']: ongrid(*fit[j]) for j, o in keep.items()}
        else:
            cur = cnt([o['s'] * CI for o in h]); wv = witness(cur=cur); need = cnt(wv[1]); R['equal_plan'] = {'room_in': wv[0], 'pitch_in': wv[2], 'counts_now': cur, 'counts_wanted': need}
            by = {}; [by.setdefault(sidx(o['s'] * CI), []).append(o) for o in h]; gone = [o for i, os_ in by.items() for o in os_[need[i]:]]
            for i, (a, c) in enumerate(zip(need, cur)):
                for _ in range(a - c): pick(by[i][0]); u.css('#xDup'); pg.wait_for_timeout(300)
        for o in gone: pick(o); u.key('Delete'); pg.wait_for_timeout(300)
        free(u); M('4 count set: ' + ', '.join(o['id'] for o in gone) if gone else '4 count set')
        h = u.read(HOST, [wid])['wins']
        if mode != 'chosen':
            wv = witness(need=cnt([o['s'] * CI for o in h])); R['equal_witness'] = wv and {'room_in': wv[0], 'pitch_in': wv[2], 'left_edges_in': wv[1]}
            if not wv: raise SystemExit(f"no equal spacing with these counts {cnt([o['s'] * CI for o in h])} {[round(o['s'] * CI, 1) for o in h]} stretches {bare} plan {R.get('equal_witness_for_adding')}")
            targets = {o['id']: x for o, x in zip(h, wv[1])}
        R['targets_in'] = targets
        # 2. move each by its distance field, those going left from the left, then those going right from the right, so none passes another
        def move(o, x):
            sel = pick(o); fc = u.read(STRETCH, [wid, o['id']]); shrunk = False; rec = {'id': o['id'], 'selected': sel, 'from_in': o['s'] * CI, 'to_in': x}
            if not fc:      # overlapping a face: the arrow keys, a drag and the distance field all leave it where it is; typing its own width again re-places it in its clear space
                # (the same width typed again leaves it too), so: 4 in narrower, placed 2 in further on, then its width typed back, which keeps its centre
                u.css('#nW'); u.key('Meta+a'); u.type(f"{round(o['width'] * CI - 4, 4)}"); u.key('Enter'); pg.wait_for_timeout(350); fc = u.read(STRETCH, [wid, o['id']]); shrunk = True; x += 2
                rec['narrowed_now_in'] = round(u.read(f"window.__rg.state.wins['{o['id']}'].s") * CI, 4); pick({**o, 's': u.read(f"window.__rg.state.wins['{o['id']}'].s")})
            if not fc: rec['refused'] = 'not inside a stretch'; R.setdefault('moves', []).append(rec); return
            v = round(x - fc[0] * CI, 4); rec['typed'] = f'{v}"'; u.css('#oA'); u.key('Meta+a'); u.type(f'{v}"'); u.key('Enter'); pg.wait_for_timeout(350)
            if shrunk: u.css('#nW'); u.key('Meta+a'); u.type(f"{round(o['width'] * CI, 4)}"); u.key('Enter'); pg.wait_for_timeout(350); rec['width_back_in'] = round(u.read(f"window.__rg.state.wins['{o['id']}'].width") * CI, 4)
            rec['now_in'] = round(u.read(f"window.__rg.state.wins['{o['id']}'].s") * CI, 4); rec['toast'] = u.read("document.querySelector('#toast')?.textContent || ''"); R.setdefault('moves', []).append(rec)
        R['left_as_they_are'] = [o['id'] for o in h if overlap(o['s'] * CI) <= 1e-6 and mode == 'chosen']; h = [o for o in h if o['id'] not in R['left_as_they_are']]
        left = [o for o in h if targets[o['id']] < o['s'] * CI - 1e-6]; right = [o for o in h if targets[o['id']] > o['s'] * CI + 1e-6]
        for o in left: move(o, targets[o['id']])
        for o in reversed(right): move(o, targets[o['id']])
        for e in R.get('entrances_before', []):
            hh = u.read(HOST, [wid])['wins']; c = e['mid'] * CI; j = next((i for i, (p, q) in enumerate(allb) if p <= c <= q), None)
            o = next((o for o in hh if j is not None and allb[j][0] <= (o['s'] + o['width'] / 2) * CI <= allb[j][1]), None)
            if not o or not e['door']: R.setdefault('entrances_not_restored', []).append(e); continue
            if u.read(f"window.__rg.state.wins['{o['id']}'].door || null") == e['door']: R.setdefault('entrances_kept', []).append({'was': e, 'now_in': o['id']}); continue      # since BAY-06 the card keeps them: nothing to put back
            pick(o, .5); u.key('i'); pg.wait_for_timeout(800); u.css('#evDoor'); pg.wait_for_timeout(300)
            for k, v in (('dw', e['door']['width'] * CI), ('dh', e['door']['head'])): pg.fill(f'[data-f={k}]', f'{v:g}"'); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(200)
            d = u.read(f"window.__rg.state.wins['{o['id']}'].door")
            if d and d.get('swing') != e['door'].get('swing'): u.css('#evSwing'); pg.wait_for_timeout(200)
            R.setdefault('entrances_restored', []).append({'was': e, 'now_in': o['id'], 'door_now': u.read(f"window.__rg.state.wins['{o['id']}'].door")}); u.css('#evX'); free(u)
        free(u); after = M('5 after'); g_after = u.read(GRAPH)
        # 3. a cancelled edit: a new distance typed, then Esc
        o = u.read(HOST, [wid])['wins'][0]; pick(o); u.css('#oA'); u.key('Meta+a'); u.type('0"'); u.key('Escape'); pg.wait_for_timeout(200); free(u); pg.wait_for_timeout(300)
        R['cancel'] = {'graph_unchanged': u.read(GRAPH) == g_after, 'steps_unchanged': steps(u.read(DOC)) == after['steps']}
        # 4. undo every step back to the start, redo them all
        k = after['steps'][0][1] - st_before[0][1]; R['steps_added'] = k
        for _ in range(k): u.css('#bUndo'); pg.wait_for_timeout(120)
        pg.wait_for_timeout(400); R['undo_all_is_start'] = u.read(GRAPH) == g_before; M('6 undo all')
        for _ in range(k): u.css('#bRedo'); pg.wait_for_timeout(120)
        pg.wait_for_timeout(400); R['redo_all_is_after'] = u.read(GRAPH) == g_after; M('7 redo all')
        # 5. save, 3D from the street, reopen, IFC from the reopened copy
        free(u); saved(u, f'{name}-b5.json')
        u2 = window(b); u, pg = u2, u2.p; opened(u, OUT / f'{name}-b5.json'); M('8 reopened'); R['reopened_is_after'] = u.read(GRAPH) == g_after
        # 3D of the reopened copy: Stroom's first view looks at the street side (the row's wall faces the camera); the whole building, every level
        u.css('#b3d'); pg.wait_for_timeout(1500)
        if two: u.css('text=Whole building'); pg.wait_for_timeout(1500)
        pg.screenshot(path=str(OUT / f'{name}-b5-3d-street.png')); u.css('#b3d'); pg.wait_for_timeout(400)
        for i in range(len(levels(u))):
            level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg')
            with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
            d.value.save_as(OUT / f'{name}-b5-reopened-L{i + 1}.ifc')
        level(u, 0); R['errors'] = u.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{name}.b5.json').write_text(json.dumps(R, indent=1)); print('done', flush=True); b.close()
finally: srv.terminate()
