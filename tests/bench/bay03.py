"""BAY-03: no save that nobody asked for. Real mouse and keyboard only (user.py lint); reads only to compare. Nothing but this computer is reached.
  OUT=folder python tests/bench/bay03.py NAME FROM TO       on OUT/NAME.json, the straight row with FROM in it
Counts, in the page: every write of the project to the browser's storage (localStorage and IndexedDB), and the undo steps in the project."""
import json, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
COUNT = """(() => { window.__writes = 0; const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('stroom.project')) window.__writes++; return s.call(this, k, v); };
  const p = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { window.__writes++; return p.apply(this, a); }; })()"""
def window3(b):
    cx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); cx.add_init_script(COUNT)
    cx.route('**/*', lambda r: r.continue_() if r.request.url.startswith((f'http://127.0.0.1:{PORT}', 'blob:', 'data:')) else (blocked.append(r.request.url.split('/')[2]), r.abort()))
    p = cx.new_page(); p.goto(f'http://127.0.0.1:{PORT}/?old'); p.wait_for_function('window.__rg && window.__rg.A'); return User(p, OUT)
def steps(doc):
    """undo steps kept in the project: (ops on the current branch, where the head is), for every level"""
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
        b = pw.chromium.launch(channel='chrome', headless=True); u = window3(b); pg = u.p
        name, n0, n1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); R = {'name': name, 'from': n0, 'to': n1}; opened(u, OUT / f'{name}.json')
        doc = lambda: u.read(DOC); pv = lambda: u.read('window.__rg.preview ? Object.values(window.__rg.preview.s.rows).map(r => r.n).sort((a, b) => a - b) : null')
        rows = lambda: sorted(r['n'] for r in u.state()['rows'].values())
        def enter():
            free(u); s = u.state(); r = next(r for r in s['rows'].values() if (lambda w: w['y1'] == w['y2'])(s['walls'][r['wall']])); w = s['walls'][r['wall']]; o = next(o for o in s['wins'].values() if o.get('row') == r['id'] and o['i'] == 1); m = o['s'] + o['width'] / 2
            p = (w['x1'] + m * (1 if w['x2'] > w['x1'] else -1), w['y1']); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(700)
        def mark(): pg.wait_for_timeout(1500); return {'doc': doc(), 'writes': u.read('window.__writes'), 'steps': steps(doc())}
        def same(m0, t0):
            """nothing kept, nothing written, nothing shown: exactly as before"""
            m = mark(); return {'unchanged': m['doc'] == m0['doc'], 'writes': m['writes'] - m0['writes'], 'steps': m['steps'], 'preview left': pv(), 'ms': round((time.time() - t0) * 1000)}
        enter(); m0 = mark(); R['steps at start'] = m0['steps']; card = f'[data-n="{n1}"]'; e = pg.locator('#evC').bounding_box(); mid = (e['x'] + e['width'] / 2, e['y'] + 12); way = 1 if n1 < n0 else -1
        def wheel(k, gap=60):
            pg.mouse.move(*mid)
            for _ in range(k): pg.mouse.wheel(0, 40 * way); pg.wait_for_timeout(gap)
        # 1 pointing at a number, then Esc without moving the pointer
        pg.locator(card).scroll_into_view_if_needed(); pg.hover(card); pg.wait_for_timeout(450); a = pv(); t0 = time.time(); u.key('Escape'); pg.wait_for_timeout(300); R['1 point, Esc, pointer still'] = {'shown while pointing': a, **same(m0, t0)}
        u.key('Escape'); u.key('Escape'); pg.mouse.move(700, 250); enter(); m0 = mark()
        # 2 wheel, then nothing at all for 2.5 s
        t0 = time.time(); wheel(abs(n1 - n0)); t1 = time.time(); a = pv(); R['2 wheel, then nothing'] = {'shown': a, 'first preview after last notch ms': None, **same(m0, t0)}
        u.key('Escape'); pg.wait_for_timeout(200)
        if not pg.locator('#evC').count(): enter()
        m0 = mark()
        # 3 wheel, then Esc with the pointer still on the drawing
        wheel(abs(n1 - n0)); a = pv(); t0 = time.time(); u.key('Escape'); R['3 wheel, Esc, pointer still'] = {'shown': a, **same(m0, t0)}
        if not pg.locator('#evC').count(): enter()
        m0 = mark()
        # 4 rapid wheel: 12 notches 15 ms apart, back and forth, ending on the wanted number
        t0 = time.time(); pg.mouse.move(*mid)
        for k in [way] * (abs(n1 - n0) + 3) + [-way] * 3 + [way, -way, way, -way]: pg.mouse.wheel(0, 40 * k); pg.wait_for_timeout(15)
        pg.wait_for_timeout(120); a = pv(); R['4 rapid wheel'] = {'shown 120 ms after the last notch': a, 'wanted': n1, **same(m0, t0)}
        if not pg.locator('#evC').count(): enter()
        # 5 confirmed: Enter keeps what the wheel shows, as one step
        t0 = time.time(); u.key('Enter'); m5 = mark(); R['5 wheel, Enter'] = {'rows': rows(), 'writes': m5['writes'] - m0['writes'], 'steps': m5['steps'], 'preview left': pv(), 'ms': round((time.time() - t0) * 1000)}
        after_enter = u.read(SNAP); print(json.dumps(R, indent=1), flush=True)
        if pg.locator('#evX').count(): u.css('#evX')
        free(u)
        u.css('#bUndo'); pg.wait_for_timeout(400); R['undo'] = {'rows': rows(), 'doc is the start': doc() == m0['doc'] or steps(doc()) == m0['steps']}
        u.css('#bRedo'); pg.wait_for_timeout(400); R['redo'] = {'rows': rows(), 'same as confirmed': u.read(SNAP) == after_enter}
        saved(u, f'{name}-b3.json'); u2 = window3(b); opened(u2, OUT / f'{name}-b3.json'); R['reopened same as confirmed'] = u2.read(SNAP) == after_enter
        # 6 parity: the same number kept by a click on its card, in a fresh window
        u3 = window3(b); u, pg = u3, u3.p; opened(u, OUT / f'{name}.json'); enter(); pg.locator(card).scroll_into_view_if_needed(); u.css(card); pg.wait_for_timeout(500); by_click = u.read(SNAP)
        R['click and wheel+Enter give the same'] = {k: by_click[k] == after_enter[k] for k in ('rows', 'wins', 'doors', 'cut', 'inside', 'red')}
        if pg.locator('#evX').count(): u.css('#evX')
        free(u)
        for t, uu in (('click', u3), ('enter', u2)):
            uu.css('#bIfc'); uu.p.wait_for_selector('#ifcDlg')
            with uu.p.expect_download(timeout=60000) as d: uu.css('#ifcGo')
            d.value.save_as(OUT / f'{name}-b3-{t}.ifc'); uu.p.wait_for_timeout(500)
        R['errors'] = u.errors + u2.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{name}.b3.json').write_text(json.dumps(R, indent=1)); print(json.dumps(R, indent=1))
        b.close()
finally: srv.terminate()
