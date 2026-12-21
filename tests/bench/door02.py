"""DOOR-02: does something that refers to an opening end up on another one when a row shrinks and grows again? Evidence only: changes nothing in Stroom.
Real mouse and keyboard only (user.py lint); reads only to compare. Works on copies in OUT. ROOT=folder runs another copy of the code.
  OUT=folder python tests/bench/door02.py draw back             test data, not a real building: a rectangle whose front is drawn from right to left, two windows of their own and one entrance
  OUT=folder python tests/bench/door02.py run slant|back|block   repeat, change one by itself, a chair grouped with a plain copy, fewer, true undo and redo, save, reopen, more from another one, later edits
  OUT=folder python tests/bench/door02.py gone slant             one deleted by hand, then fewer and more
  OUT=folder python tests/bench/door02.py windows shop           an ordinary row: the last window changed by itself, one fewer, one more
-> OUT/NAME.ids.json, IFC and plan at every stage, pictures"""
import json, math, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
GRAPH = "JSON.stringify({ w: window.__rg.state.walls, o: window.__rg.state.wins, d: window.__rg.state.doors, r: window.__rg.state.rows || {}, g: window.__rg.state.groups || {}, f: window.__rg.state.furn })"
LOOK = """(pre) => { const g = window.__rg, p = pre ? g.preview : { s: g.state, A: g.A }; if (!p) return null; const r = (v) => Math.round(v * 6000) / 1000, s = p.s;
  return { open: Object.values(s.wins).sort((a, b) => a.wall < b.wall ? -1 : a.wall > b.wall ? 1 : a.s - b.s).map(o => ({ id: o.id, host: o.wall, row: o.row ?? null, n: o.i ?? null, left_in: r(o.s), width_in: r(o.width), sill: o.sill, head: o.head, door: o.door ? [r(o.door.width), o.door.head, o.door.swing] : null, own: (o.row && s.rows[o.row].own?.[o.i]) || null, lock: !!o.lock, cut: !!p.A.wins.find(q => q.id === o.id)?.valid })),
    groups: s.groups || {}, rows: s.rows || {}, sel: [...g.ui.selSet], doors: Object.keys(s.doors) }; }"""
CARDS = "() => [...document.querySelectorAll('[data-w]')].map(b => ({ k: b.dataset.w, no: b.classList.contains('no'), says: b.innerText.replace(/\\s*\\n\\s*/g, ' | ') }))"
act, name = argv[1:3]
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p; R = {'name': name, 'what': act, 'steps': []}
        def zoom(p, sc):
            for _ in range(4):
                u.zoom_to(p[0] - 360 / sc, p[1] - 310 / sc, p[0] + 360 / sc, p[1] + 310 / sc); x, y = u.scr(*p)
                if 400 < x < 1020 and 220 < y < 700: return
        def field(q, v): pg.fill(q, v); pg.press(q, 'Enter'); pg.wait_for_timeout(200)
        def shut():
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); pg.wait_for_timeout(120)
        def mid(o, off=0): w = u.state()['walls'][o['wall']]; L = math.dist((w['x1'], w['y1']), (w['x2'], w['y2'])); t = (o['s'] + o['width'] / 2) / L; d = ((w['x2'] - w['x1']) / L, (w['y2'] - w['y1']) / L); return (w['x1'] + d[0] * L * t - d[1] * off, w['y1'] + d[1] * L * t + d[0] * off)
        def win(i): return u.state()['wins'][i]
        def pick(i): free(u); p = mid(win(i)); zoom(p, 8); u.click(*p); pg.wait_for_timeout(200)
        def elev(i): pick(i); g = u.read('window.__rg.ui.sel'); assert g == i, ('picked', g, 'not', i); u.key('i'); pg.wait_for_timeout(500)
        def inside(i, by):      # the elevation opened from another one, then this one clicked there: a click on the plan takes its group along
            elev(by); e = pg.locator('#evC').bounding_box(); y = e['y'] + e['height'] - 70
            for k in range(4, 97): 
                pg.mouse.click(e['x'] + e['width'] * k / 100, y); pg.wait_for_timeout(30)
                if u.read('window.__rg.ui.sel') == i: return
            raise AssertionError(('not found in the elevation', i))
        def look(pre=False): return u.read(LOOK, pre)
        def row(T=None): T = T or look(); g = next((o['row'] for o in T['open'] if o['id'] == R.get('e')), None); return [o for o in T['open'] if o['row'] and o['row'] == R.get('row', g)]
        def cards(n): u.css('#evRep') if pg.locator('#evRep').count() else None; pg.wait_for_timeout(200); field('#evNum', str(n)); pg.wait_for_timeout(200); return pg.evaluate(CARDS)
        def ask():
            if not (pg.locator('#ask').count() and pg.locator('#ask').is_visible()): return None
            t = pg.inner_text('#ask').replace('\n', ' | '); u.css('#ask button >> nth=1'); pg.wait_for_timeout(400); return t
        def to(i, n, cancel=False):
            """from opening i: n in the row. The preview, Cancel or Use this; the question, if there is one, answered 'Do it anyway'"""
            g = u.read(GRAPH); elev(i); C = [c for c in cards(n)]; k = next((c['k'] for c in C if not c['no']), None); r = {'cards': [c['says'] for c in C]}
            if not k: r['refused'] = True; u.css('#evNot'); shut(); return r
            u.css(f'[data-w="{k}"]'); pg.wait_for_timeout(250); p = look(True); r['preview'] = [(o['id'], o['left_in']) for o in p['open'] if o['row']]; r['_p'] = {o['id'] for o in p['open']}
            if cancel: u.css('#evNot'); shut(); r['cancel_exact'] = u.read(GRAPH) == g; return r
            u.css('#evUse'); pg.wait_for_timeout(400); r['asked'] = ask(); shut(); T = look(); r['kept_is_preview'] = [(o['id'], o['left_in']) for o in T['open'] if o['row']] == r['preview']; return r
        def note(step, r=None, ifc=False):
            r = {k: v for k, v in (r or {}).items() if k != '_p'}; r = {'step': step, **r, **look(), 'marks': u.read("window.__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg)")}
            if ifc: free(u); u.css('#bIfc'); pg.wait_for_selector('#ifcDlg'); f = f'{name}-{len(R["steps"])}.ifc'
            if ifc:
                with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
                d.value.save_as(OUT / f); pg.wait_for_timeout(250); u.key('Escape') if pg.query_selector('#ifcDlg') else None; r['ifc'] = f
            R['steps'].append(r); print(f"{len(R['steps']) - 1:2} {step}" + ''.join(f' · {k} {v}' for k, v in r.items() if k in ('cancel_exact', 'kept_is_preview', 'exact', 'asked', 'refused', 'locked', 'deleted', 'wanted', 'got', 'takes_along') and v is not None)); print('    ', ' '.join(f"{o['id']}@{o['left_in']:g}{'D%g%+d' % (o['door'][0], o['door'][2]) if o['door'] else ''}{'*' if o['own'] else ''}{'L' if o['lock'] else ''}{'' if o['cut'] else '!'}" for o in r['open']), '| groups', list(r['groups'].values()), '| sel', r['sel'], flush=True); return r
        def reopen():
            global u, pg
            f = f'{name}-{len(R["steps"])}.json'; saved(u, f); g = u.read(GRAPH); R.setdefault('errors', []).extend(u.errors); pg.context.close(); u = window(b); pg = u.p; opened(u, OUT / f); return u.read(GRAPH) == g
        def back(want, key='Meta+z'):
            k = 0
            while u.read(GRAPH) != want and k < 5: free(u); u.key(key); pg.wait_for_timeout(200); k += 1
            return {'exact': u.read(GRAPH) == want, 'presses': k}
        def chair(i):      # dragged from the list onto the floor beside opening i, then grouped with it: click, Shift+click, Cmd+G
            free(u); p = mid(win(i), 9 if name != 'block' else -9); zoom(p, 7); had = set(u.state()['furn']); t = pg.locator('.ti-btn[data-type=armchair]'); t.scroll_into_view_if_needed(); q = t.bounding_box(); pg.mouse.move(q['x'] + 20, q['y'] + 10); pg.mouse.down(); pg.mouse.move(*u.scr(*p), steps=8); pg.mouse.up(); pg.wait_for_timeout(250); c = next(x for x in u.state()['furn'] if x not in had)
            pick(i); f = u.state()['furn'][c]; pg.keyboard.down('Shift'); u.click(*seat(c)); pg.keyboard.up('Shift'); pg.wait_for_timeout(150); assert set(u.read('[...window.__rg.ui.selSet]')) == {i, c}, u.read('[...window.__rg.ui.selSet]'); u.key('Meta+g'); pg.wait_for_timeout(250); return c
        def seat(c): return tuple(u.read('(c) => { const f = window.__rg.A.furn.find(x => x.f.id === c); return [f.cx, f.cy]; }', c))
        def touch(c): free(u); p = seat(c); zoom(p, 7); u.click(*seat(c)); pg.wait_for_timeout(200); return u.read('[...window.__rg.ui.selSet]')
        def pic(t): free(u); u.css('#bFit'); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / f'{name}-{t}.png'))
        if act == 'draw':
            x, y = u.scr(20, 60); pg.mouse.move(420, 660); [pg.mouse.wheel((x - 900) / 4 or 1, (y - 620) / 4) for _ in range(4)]
            def line(x, y, t, first=False):
                u.key('w') if u.read('window.__rg.ui.tool') != 'wall' else None; zoom((x, y), 8) if not first else None; u.click(x, y); u.type(t); u.key('Enter'); pg.wait_for_timeout(250); u.key('Escape'); u.key('Escape') if u.read('!!window.__rg.ui.chain') else None
            line(20, 60, "60'<180", True); front = next(iter(u.state()['walls'])); line(20, 60, "20'<90"); line(-100, 60, "20'<90"); line(-100, 20, "60'<0"); F = u.state()['walls'][front]; print('front', F['x1'], '->', F['x2'])
            free(u); zoom((-40, 60), 8); u.click(-40, 60); u.css('#wElev'); pg.wait_for_timeout(500); u.css('[data-sh=rect]'); u.css('[data-fi=glass]')
            for px, w, sill, head in ((.12, "5'", "2'6", "7'6"), (.86, "4'", "3'", "7'"), (.4, "4'6", '0"', "7'8")):
                e = pg.locator('#evC').bounding_box(); g = e['y'] + e['height'] - 52; h = e['x'] + e['width'] * px; had = set(u.state()['wins']); pg.mouse.move(h - 12, g); pg.mouse.down(); pg.mouse.move(h, g - 25, steps=4); pg.mouse.move(h + 12, g - 60, steps=4); pg.mouse.up(); pg.wait_for_timeout(250); i = next(i for i in u.state()['wins'] if i not in had)
                for k, v in (('width', w), ('head', head), ('sill', sill)): field(f'[data-f={k}]', v)
            shut(); elev(i); u.css('#evDoor'); pg.wait_for_timeout(200); field('[data-f=dw]', "3'"); field('[data-f=dh]', "6'10"); u.css('#evSwing'); shut(); note('drawn'); saved(u, f'{name}.json')
        elif act == 'run':
            opened(u, OUT / f'{name}.json'); T = look(); e = R['e'] = next(o['id'] for o in T['open'] if o['door']); note('start', ifc=True); r = to(e, 3); W = row(); pick2 = W[1]['id']; note('repeated to 3', r)
            elev(pick2); field('[data-f=dw]', "2'8"); u.css('#evSwing'); pg.wait_for_timeout(200); shut(); note('the middle one changed by itself'); ed = pick2
            r = to(ed, 2, True); out = next(o['id'] for o in row() if o['id'] not in r['_p']); note('2 tried and cancelled', r); c = chair(out); R.update(edited=ed, removed=out, chair=c); S3 = u.read(GRAPH); note(f'a chair grouped with {out}', ifc=True); pic('3')
            r = to(ed, 2); S2 = u.read(GRAPH); note('2 in the row', r); note('true undo', back(S3)); note('true redo', back(S2, 'Meta+Shift+z'), ifc=True); pic('2')
            ok = reopen(); s = touch(c); note('saved and opened again; the chair clicked', {'exact': ok, 'takes_along': s})
            other = next(o['id'] for o in row() if o['id'] != ed); r = to(ed, 3, True); note(f'3 tried from {ed} and cancelled', r); r = to(other, 3); G3 = u.read(GRAPH); note(f'3 again, from {other}', r, ifc=True); pic('3-again'); s = touch(c); pg.screenshot(path=str(OUT / f'{name}-chair.png')); R['after_regrow_the_chair_takes'] = s
            u.key('l'); pg.wait_for_timeout(250); L = [o['id'] for o in look()['open'] if o['lock']]; note('the chair clicked, L pressed', {'locked': L}); back(G3); touch(c); u.key('Delete'); pg.wait_for_timeout(300); q = ask(); now = look()['open']; note('the chair clicked, Delete pressed', {'asked': q, 'deleted': [o['id'] for o in json.loads(G3)['o'].values() if o['id'] not in {x['id'] for x in now}]}); note('undone', back(G3))
            note('back to 2 by undo', back(S2)); note('back to the first 3 by undo', back(S3)); note('forward to the last 3 by redo', back(G3, 'Meta+Shift+z'))
            new = next(o['id'] for o in row() if o['id'] not in (ed, other)); inside(new, other); u.css('#evSwing'); pg.wait_for_timeout(200); shut(); ok = reopen(); note(f'{new} turned by itself, saved, opened again', {'exact': ok}, ifc=True); r = to(other, 4); note('4 in the row', r); ok = reopen(); note('saved, opened again', {'exact': ok}, ifc=True)
        elif act == 'gone':
            opened(u, OUT / f'{name}.json'); T = look(); e = R['e'] = next(o['id'] for o in T['open'] if o['door']); r = to(e, 3); note('repeated to 3', r); out = row()[-1]['id']; pick(out); u.key('Delete'); pg.wait_for_timeout(300); note(f'{out} deleted by hand', {'asked': ask()})
            for n in (2, 3, 4): r = to(e, n); r['wanted'], r['got'] = n, len(row()); note(f'{n} asked for, {r["got"]} there', r)
        elif act == 'windows':
            opened(u, OUT / f'{name}.json'); T = look(); R['row'] = next(o['row'] for o in T['open'] if o['row']); W = row(); last = W[-1]['id']; note('start', ifc=True); elev(last); u.css('#evOnly'); field('[data-f=width]', "4'"); field('[data-f=sill]', "3'"); shut(); note(f'{last} changed by itself'); c = chair(last); R.update(edited=last, chair=c); S = u.read(GRAPH); note(f'a chair grouped with {last}', ifc=True)
            r = to(W[0]['id'], 3); S2 = u.read(GRAPH); note('3 in the row', r); note('true undo', back(S)); note('true redo', back(S2, 'Meta+Shift+z')); ok = reopen(); r = to(W[1]['id'], 4); note('4 again, from another one', {**r, 'exact': ok}, ifc=True); s = touch(c); R['back_to_4_the_chair_takes'] = s; print('chair takes', s); note('undone', back(S2)); r = to(W[1]['id'], 5); note('5 in the row, from another one', r, ifc=True); R['after_regrow_the_chair_takes'] = touch(c); print('chair takes', R['after_regrow_the_chair_takes'])
        R.setdefault('errors', []).extend(u.errors); (OUT / f'{name}{"" if act == "run" else "-" + act}.ids.json').write_text(json.dumps(R, indent=1)); print(name, act, 'done', R['errors']); b.close()
finally: srv.terminate()
