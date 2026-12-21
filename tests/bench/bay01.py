"""BAY-01: what happens when the number in a row is changed and something stands in the way. Evidence only; changes nothing in Stroom.
Every change is made with the mouse and keyboard (user.py, lint). Reads are used only to compare. Nothing but this computer is reached.

  IN=hotel.json OUT=folder python tests/bench/bay01.py piers      draws the 36 piers by hand on a copy -> hotel-piers.json
  OUT=folder python tests/bench/bay01.py fixtures                 test data, not real buildings: a row of rooms, and the same front with nothing behind it
  OUT=folder python tests/bench/bay01.py run NAME FROM TO         the whole sequence on OUT/NAME.json, the row with FROM in it"""
import json, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; OUT = Path(os.environ['OUT']); OUT.mkdir(parents=True, exist_ok=True); PORT = int(os.environ.get('PORT', 8891)); what = sys.argv[1]
srv = subprocess.Popen([sys.executable, 'tools/serve.py', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
blocked = []

def window(b):
    """a browser window of its own, empty, that can reach this computer only"""
    cx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    cx.route('**/*', lambda r: r.continue_() if r.request.url.startswith((f'http://127.0.0.1:{PORT}', 'blob:', 'data:')) else (blocked.append(r.request.url.split('/')[2]), r.abort()))
    p = cx.new_page(); p.goto(f'http://127.0.0.1:{PORT}/?old'); p.wait_for_function('window.__rg && window.__rg.A'); return User(p, OUT)
def opened(u, f): u.p.set_input_files('#file', str(f)); u.p.wait_for_function("document.querySelector('#toast')?.textContent === 'Project opened'", timeout=30000); u.p.wait_for_timeout(1500)
def saved(u, f):
    with u.p.expect_download() as d: u.css('#bExport')
    d.value.save_as(OUT / f)
DOC = 'JSON.stringify(window.__rg.project)'
SNAP = """() => { const g = window.__rg, s = g.state, A = g.A, live = (A.wins || []); return { rows: s.rows || {}, wins: s.wins, doors: Object.keys(s.doors).sort(),
  cut: Object.fromEntries(live.map(w => [w.id, w.valid])), from: Object.fromEntries(live.filter(w => w.from).map(w => [w.id, w.from.name])), inside: (A.doors || []).filter(d => d.inside).map(d => [d.id, d.valid]),
  red: A.checks.filter(c => c.kind === 'geometry').map(c => c.msg), red_n: A.counts.geometry }; }"""
def levels(u): return u.read('window.__rg.project.levelOrder')
def level(u, i):
    if len(levels(u)) > 1: u.css(f'[data-level="{levels(u)[i]}"]'); u.p.wait_for_timeout(350)
def free(u): u.key('Escape'); u.key('Escape'); u.key('v')
def near(u, p, sc):
    for _ in range(60):
        s = u.scale(); r = math.log(sc / s)
        if abs(r) < .06: break
        u.p.mouse.move(700, 440); u.p.mouse.wheel(0, math.copysign(max(40, min(400, abs(r) / .0015)), -r))
        if u.scale() == s: break
    for _ in range(40):
        x, y = u.scr(*p)
        if 400 < x < 1020 and 220 < y < 700: return
        u.p.mouse.move(700, 440); u.p.mouse.wheel((x - 700) or 1, y - 440)

try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        if what == 'piers':
            opened(u, os.environ['IN'])
            def line(x, y, t):
                if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
                if u.read('document.getElementById("dkT").value') != '36': pg.fill('#dkT', '36'); pg.press('#dkT', 'Enter')
                near(u, (x, y), 9); u.click(x, y); u.type(t); u.key('Enter'); pg.wait_for_timeout(250); u.key('Escape')
                if u.read('!!window.__rg.ui.chain'): u.key('Escape')
            for i in (0, 1):
                free(u); level(u, i); n = len(u.state()['walls'])
                for k in range(1, 10): line(round((k * 27.2 - 1) * 2) / 2 + 32, 345, "2'<270")
                for k in range(1, 10): line(31, round((k * 27.2 - 1) * 2) / 2 + 74, "2'<180")
                print('level', i + 1, 'walls', n, '->', len(u.state()['walls']), 'red', u.read(SNAP)['red'])
            free(u); level(u, 0); saved(u, 'hotel-piers.json')
        elif what == 'fixtures':
            blank = u.read('JSON.parse(' + DOC + ')')
            for name, cross in (('rooms', [40, 80, 120]), ('clear', [])):
                W = {'front': (0, 60, 160, 60), 'left': (0, 0, 0, 60), 'right': (160, 60, 160, 0), 'back': (160, 0, 0, 0), **{f'cross{x}': (x, 0, x, 60) for x in cross}}
                p = json.loads(json.dumps(blank)); p['branches']['main']['ops'] = [{'t': 'batch', 'label': 'TEST DATA, not a real building', 'ops': [{'t': 'addWall', 'id': k, 'x1': a, 'y1': c, 'x2': d, 'y2': e, 'thick': 8} for k, (a, c, d, e) in W.items()]}]; p['head'] = 1
                f = OUT / f'{name}-walls.json'; f.write_text(json.dumps({'project': p})); u = window(b); pg = u.p; opened(u, f)
                near(u, (20, 60), 8); u.click(20, 60); u.css('#wElev'); pg.wait_for_timeout(400); pg.click('[data-sh]:not(.on)') if 'arch' == u.read('document.querySelector("[data-sh].on").dataset.sh') else None; e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52
                pg.mouse.move(e['x'] + 300, g - 60); pg.mouse.down(); pg.mouse.move(e['x'] + 340, g - 100, steps=4); pg.mouse.move(e['x'] + 360, g - 130, steps=4); pg.mouse.up(); pg.wait_for_timeout(200)
                for k, v in (('width', "5'"), ('head', "7'"), ('sill', "3'")): pg.fill(f'[data-f={k}]', v); pg.press(f'[data-f={k}]', 'Enter'); pg.wait_for_timeout(120)
                u.css('[data-n="4"]'); pg.wait_for_timeout(300); print(name, json.dumps(u.read(SNAP))[:900]); u.css('#evX'); saved(u, f'{name}.json')
        elif what == 'run':
            name, n0, n1 = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); R = {'name': name, 'from': n0, 'to': n1}; opened(u, OUT / f'{name}.json'); two = len(levels(u)) > 1
            shot = lambda t: pg.screenshot(path=str(OUT / f'{name}-{t}.png'))
            def both():
                """what is stored and what is cut, on every level"""
                d = []
                for i in range(len(levels(u))): level(u, i); d.append(u.read(SNAP))
                level(u, 0); return d
            def pictures(t):
                for i in range(len(levels(u))): level(u, i); u.css('#bFit'); pg.wait_for_timeout(500); shot(f'{t}-L{i + 1}-plan')
                u.css('#b3d'); pg.wait_for_timeout(1300)
                if pg.locator('#bWhole').is_visible(): u.css('#bWhole'); pg.wait_for_timeout(900)
                pg.mouse.move(690, 560); pg.mouse.down(); pg.mouse.move(690, 512, steps=20); pg.mouse.up(); pg.wait_for_timeout(900); shot(f'{t}-3d'); u.css('#b3d'); pg.wait_for_timeout(500); level(u, 0)
            def ifc(t):
                for i in range(len(levels(u))):
                    level(u, i); free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); R.setdefault('ifc_window', {})[f'{t}-L{i + 1}'] = pg.inner_text('.ifc-lists')[:1500]
                    with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                    d.value.save_as(OUT / f'{name}-{t}-L{i + 1}.ifc'); pg.wait_for_timeout(700)
                    if pg.query_selector('#ifcDlg'): u.key('Escape')
                level(u, 0)
            def enter():
                """the first opening of the wanted row is clicked on the plan, and I opens its wall seen square on"""
                free(u); s = u.state(); r = next(r for r in s['rows'].values() if (lambda w: w['y1'] == w['y2'])(s['walls'][r['wall']])); w = s['walls'][r['wall']]; o = next(o for o in s['wins'].values() if o.get('row') == r['id'] and o['i'] == 1); m = o['s'] + o['width'] / 2
                p = (w['x1'] + m * (1 if w['x2'] > w['x1'] else -1), w['y1']); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(700); return r['id']
            doc = lambda: u.read(DOC)
            G = []
            for i in range(len(levels(u))): level(u, i); G.append({'walls': u.state()['walls'], 'z0': u.read('window.__rg.stack.levels[window.__rg.stack.cur].elev')})
            level(u, 0); (OUT / f'{name}.walls.json').write_text(json.dumps(G))
            R['before'] = both(); pictures('1-before'); ifc('before'); rid = enter(); R['row'] = rid; d0 = doc(); card = f'[data-n="{n1}"]'
            R['selected'] = u.read('window.__rg.ui.sel'); R['offered'] = pg.eval_on_selector_all('[data-n]', 'q => q.map(x => [+x.dataset.n, !!x.querySelector(".warn"), x.title])')
            # ---- pointing at a number, and every way out of it ----
            same = {}; pg.locator(card).scroll_into_view_if_needed()
            def point(): pg.hover(card); pg.wait_for_timeout(450)
            point(); shot('2-pointing'); R['while_pointing'] = {'saved': doc() != d0, 'tried': u.read('!!window.__rg.preview && Object.values(window.__rg.preview.s.wins).length'), 'title': pg.get_attribute(card, 'title'), 'note_in_panel': pg.locator('.ev-clash').count(), 'top_bar': pg.inner_text('#bar, header')[:160] if pg.locator('#bar, header').count() == 1 else None}
            pg.mouse.move(700, 250); pg.wait_for_timeout(300); same['move off'] = doc() == d0 and not u.read('!!window.__rg.preview')
            point(); u.key('Escape'); pg.wait_for_timeout(300); same['Esc while pointing'] = doc() == d0 and not u.read('!!window.__rg.preview')
            pg.mouse.move(700, 250); pg.wait_for_timeout(100)
            if not pg.locator('#evC').count(): enter()
            point(); u.css('#evX'); pg.wait_for_timeout(300); same['close while pointing'] = doc() == d0 and not u.read('!!window.__rg.preview'); enter()
            e = pg.locator('#evC').bounding_box(); pg.mouse.move(e['x'] + e['width'] / 2, e['y'] + 12); step = 1 if n1 < n0 else -1
            for _ in range(abs(n1 - n0)): pg.mouse.wheel(0, 40 * step); pg.wait_for_timeout(60)
            R['wheel_at'] = u.read('window.__rg.preview ? Object.values(window.__rg.preview.s.rows).map(r => r.n) : null'); u.key('Escape'); pg.wait_for_timeout(1100); same['wheel, then Esc'] = doc() == d0 and not u.read('!!window.__rg.preview')
            for _ in range(abs(n1 - n0)): pg.mouse.wheel(0, 40 * step); pg.wait_for_timeout(60)
            R['wheel_only'] = {'straight after': doc() != d0}; pg.wait_for_timeout(1300); R['wheel_only']['1.3 s later, nothing pressed'] = doc() != d0; R['wheel_only']['rows'] = u.read('Object.values(window.__rg.state.rows).map(r => r.n)')
            changed = doc() != d0; u.key('Escape'); pg.wait_for_timeout(200)      # since BAY-03 the wheel only shows: Esc drops it
            if pg.locator('#evX').count(): u.css('#evX')
            free(u)
            if changed: u.css('#bUndo'); pg.wait_for_timeout(300)
            same['undo of the wheel change: rows and openings'] = [x['rows'] == y['rows'] and x['wins'] == y['wins'] for x, y in zip(both(), R['before'])]; R['cancel'] = same
            # ---- the change itself ----
            if not pg.locator('#evC').count(): enter()
            pg.locator(card).scroll_into_view_if_needed(); c0 = u.n['clicks']; u.css(card); pg.wait_for_timeout(500); R['clicks'] = u.n['clicks'] - c0; shot('3-picked'); R['panel_after'] = pg.locator('.ev-clash').all_inner_texts(); R['toast'] = u.toast(); u.css('#evX'); free(u)
            R['after'] = both(); pictures('4-after'); ifc('after'); saved(u, f'{name}-after.json')
            cmp = lambda a, c: [{k: x[k] == y[k] for k in ('rows', 'wins', 'doors', 'cut', 'from', 'inside', 'red')} for x, y in zip(a, c)]
            # ---- undo, redo ----
            u.css('#bUndo'); pg.wait_for_timeout(400); R['undo_is_before'] = cmp(both(), R['before']); ifc('undone'); u.css('#bRedo'); pg.wait_for_timeout(400); R['redo_is_after'] = cmp(both(), R['after'])
            # ---- saved, opened in another window with nothing in it, then undone there; and the number put back without undo ----
            u2, u = u, window(b); pg = u.p; opened(u, OUT / f'{name}-after.json'); R['reopened_is_after'] = cmp(both(), R['after']); ifc('reopened'); u.css('#bUndo'); pg.wait_for_timeout(400); R['undo_after_reopening_is_before'] = cmp(both(), R['before']); u.css('#bRedo'); pg.wait_for_timeout(400)
            # the old number picked again on the changed row: redo first, since undo has just given the old row back
            u.css('#bRedo'); pg.wait_for_timeout(400); enter(); back = f'[data-n="{n0}"]'; R['old number offered again'] = pg.locator(back).count() > 0
            if R['old number offered again']: pg.locator(back).scroll_into_view_if_needed(); u.css(back); pg.wait_for_timeout(400); u.css('#evX'); R['number_put_back_is_before'] = cmp(both(), R['before']); pictures('5-put-back')
            else: u.css('#evX'); R['number_put_back_is_before'] = 'not offered: the old number does not fit the changed row'
            R['errors'] = u.errors + u2.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{name}.result.json').write_text(json.dumps(R, indent=1))
            print(json.dumps({k: v for k, v in R.items() if k not in ('before', 'after', 'offered', 'ifc_window')}, indent=1))
        print('errors', u.errors, 'blocked', sorted(set(blocked))); b.close()
finally: srv.terminate()
