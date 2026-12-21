"""STUDIO-INTEGRATE-01: edits that cannot be, on a real building, in the Studio: mouse and keys only. Each must be refused with a reason, or asked about, and leave nothing.
  OUT=folder python tests/bench/studio02.py NAME FILE FROM 0       FILE is a copy; the row with FROM openings in it is worked on"""
import importlib.util, json, os, signal, socket, subprocess, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; OUT = Path(os.environ['OUT']); OUT.mkdir(parents=True, exist_ok=True); os.environ['SHOTS'] = str(OUT)
sp = importlib.util.spec_from_file_location('studio_run', ROOT / 'tests/studio/run.py'); R = importlib.util.module_from_spec(sp); sp.loader.exec_module(R)
name, file, n0, n1 = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); log = []; signal.signal(signal.SIGALRM, lambda *a: (print('STOPPED: longer than 110 s', flush=True), os._exit(2))); signal.alarm(110)
def did(op, ok, **k): log.append({'step': op, 'ok': bool(ok), **k}); print('ok  ' if ok else 'FAIL', op, {a: b for a, b in k.items() if len(str(b)) < 330} or '', flush=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=-3, stderr=-3); time.sleep(1.2)
try:
    with R.sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1, EXCLUDE localhost']); a = R.App(b.new_context(accept_downloads=True), f'http://127.0.0.1:{port}/'); a.reset(ops=None); p = a.p
        shot = lambda t: a.shot(f'{name}-{t}'); levels = lambda: a.ev('__rg.studio.api.levels().map(l => l.id)'); hist = lambda: a.ev('__rg.studio.api.steps[1]'); heap = lambda: a.ev('(window.gc && gc(), Math.round(performance.memory.usedJSHeapSize / 1e6))')
        def opened(f):
            p.click('#sJob'); a.w()
            with p.expect_file_chooser() as c: p.click('#mOpen')
            c.value.set_files(str(f)); a.w(1500)
        def level(i):
            if len(levels()) < 2: return
            if not p.is_visible('.lvls'): p.click('#sLevel'); a.w()
            p.locator('.lvls .lv-r').nth(len(levels()) - 1 - i).click(); a.w(500); a.key('Escape')
        cuts = lambda: a.ev('(__rg.A.wins || []).reduce((o, w) => (o[w.id] = !!w.valid, o), {})'); red = lambda: a.ev("__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg)")
        def both():
            d = []
            for i in range(len(levels())): level(i); d.append({'cut': cuts(), 'red': red()})
            level(0); return d
        def ifc(t):
            for i in range(len(levels())):
                level(i); a.key('Escape'); p.click('#sMore'); a.w(); p.click('#mIfc'); p.wait_for_selector('#ifcDlg')
                with p.expect_download(timeout=40000) as d: p.click('#ifcGo')
                d.value.save_as(OUT / f'{name}-{t}-L{i + 1}.ifc'); a.w(500)
                if p.query_selector('#ifcDlg'): a.key('Escape')
            level(0)
        def row(): w = a.st('wins'); return {r: sorted((k for k, o in w.items() if o.get('row') == r), key=lambda k: w[k]['s']) for r in a.st('rows')}
        def face(i):
            """the wall square on, from the plan: click the opening, press 2"""
            a.key('Escape'); a.key('0'); a.w(300); q = a.ev("i => { const w = __rg.A.wins.find(q => q.id === i) , o = __rg.state.wins[i], z = __rg.state.walls[o.wall], L = Math.hypot(z.x2 - z.x1, z.y2 - z.y1), m = o.s + o.width / 2; return [z.x1 + (z.x2 - z.x1) * m / L, z.y1 + (z.y2 - z.y1) * m / L]; }", i); a.click(*q); got = a.ids(); a.key('2'); a.w(900); return got
        def ask(answer):
            q = p.locator('#ask'); 
            if not (q.count() and q.is_visible()): return None
            t = q.inner_text().split('\n')[0]; q.locator('button').nth(answer).click(); a.w(500); return t
        opened(file); r0 = row(); rid = next(k for k, v in r0.items() if len(v) == n0); ids0 = r0[rid]; W = a.st('wins'); door = next((i for i in ids0 if W[i].get('door')), None); orig, h0 = a.whole(), hist(); STORE = "JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('stroom.project')).sort())"; a.w(1200); store = a.ev(STORE)
        same = lambda: a.whole() == orig and hist() == h0 and a.ev(STORE) == store and not a.ev('!!__rg.preview'); say = lambda: a.p.inner_text('#say').strip(); face(door or ids0[0]); kn = lambda k: p.locator('.tac').get_by_role('slider', name=k, exact=True)
        for k, v in (('How many', '900'), ('Width', "200'"), ('Head', "90'"), ('Sill', "-4'")):
            kn(k).focus(); a.key('Enter'); p.keyboard.type(v); a.key('Enter'); a.w(200); no = p.locator('.kn-in.no').count(); a.key('Escape') if no else None; a.w(300); did(f'{k}: {v}', no == 1 and same(), shown_as_wrong=bool(no))
        if door:      # an arrangement with no place for the entrance: asked first
            offers = p.locator('.ev-under [data-n]'); n = min(int(offers.nth(i).get_attribute('data-n')) for i in range(offers.count())); t = p.locator(f'.ev-under [data-n="{n}"]').first; t.scroll_into_view_if_needed(); off, why = t.get_attribute('aria-disabled') == 'true', t.get_attribute('title'); c = t.bounding_box(); p.mouse.click(c['x'] + c['width'] / 2, c['y'] + c['height'] / 2); a.w(500); shot('asked'); q = ask(0); did(f'{n} in the row: the entrance would have no opening', bool(q or off and why) and same(), greyed_out=off, said=(q or why)[-170:])
            p.mouse.move(700, 30); a.w(300)
        p.click('#sBack'); a.w(500); a.key('Escape'); a.key('0'); face(ids0[0]); a.key('Escape'); a.w(200); a.tile('Flat') if kn('How many').get_attribute('aria-disabled') == 'true' else None; a.tile('Solid'); H = a.ev('__rg.studio.api.elev.knobs.up'); a.pull((6, H * .3), (30, H * .4)); new = next((k for k in a.st('wins') if k not in W), None); did('a solid near the end of the wall', bool(new), solid=new)
        if new:
            now, h1 = a.whole(), hist(); a.word('more'); a.typed('d', '18"'); mid = a.whole(); left = 'l' if a.st('wins')[new]['s'] < 40 else 'r'
            for f, v, why in ((left, "8'", 'past the end of the wall'), (left, "-9'", 'in past its own other side'), ('d', "0", 'no depth')): a.typed(f, v); did(f'solid: {why}', a.whole() == mid, said=say()[:120])
            shot('solid'); a.key('Escape'); [a.key('Meta+z') for _ in range(hist() - h0)]; a.w(1200); did('undone: nothing left', a.whole() == orig)
        did('no page errors', not a.errors, errors=a.errors[:2]); (OUT / f'{name}.result.json').write_text(json.dumps({'file': Path(file).name, 'log': log}, indent=1)); b.close()
finally: srv.terminate()
print(sum(x['ok'] for x in log), 'of', len(log), 'steps')
