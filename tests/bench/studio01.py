"""STUDIO-INTEGRATE-01: one building at a time, worked on in the Studio as a person would: mouse and keys only. Reads are used only to compare.
  OUT=folder python tests/bench/studio01.py NAME FILE FROM TO      opens FILE (a copy), changes the row with FROM openings in it to TO, and carries on from there
Try and Esc, keep, later edits, all undone, all redone, saved, opened again, every level exported as IFC. studio01_ifc.py then reads the IFC files with IfcOpenShell."""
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
        t0 = time.time(); opened(file); did('open the copy', len(levels()) >= 1 and a.n('walls') > 0, levels=len(levels()), walls=a.n('walls'), openings=a.n('wins'), seconds=round(time.time() - t0, 1)); shot('0-plan'); m0 = heap()
        first = both(); did('before', True, levels=[[sum(x['cut'].values()), len(x['cut']), len(x['red'])] for x in first]); ifc('before'); orig = a.whole(); h0 = hist()
        r0 = row(); rid = next(k for k, v in r0.items() if len(v) == n0); ids0 = r0[rid]; doors0 = {k: o['door'] for k, o in a.st('wins').items() if o.get('door')}; pick = next((i for i in ids0 if cuts().get(i)), ids0[0]); got = face(pick); did('click an opening on the plan, press 2', a.ev('!!__rg.studio.api.elev') and got == [pick], picked=got); shot('1-wall')
        # try and leave: pointing at the number, then Esc
        tile = p.locator(f'.ev-under [data-n="{n1}"]'); there = tile.count()
        if there: tile.first.scroll_into_view_if_needed(); tile.first.hover(); a.w(500); shot('2-trying'); tried = a.ev('!!__rg.preview'); a.key('Escape'); a.w(300); did('point at the number, then Esc', tried and not a.ev('!!__rg.preview') and a.whole() == orig and hist() == h0, tried=tried); p.mouse.move(700, 30); a.w(200)
        else: did('the number is offered', False, offered=p.locator('.ev-under [data-n]').all_inner_texts())
        k = p.locator('.tac').get_by_role('slider', name='How many', exact=True); c = k.locator('canvas').bounding_box(); x, y = c['x'] + c['width'] / 2, c['y'] + c['height'] / 2; p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x, y + 30, steps=6); a.w(300); v = k.get_attribute('aria-valuetext'); a.key('Escape'); p.mouse.up(); a.w(300); did('turn the knob, Esc before letting go', a.whole() == orig and hist() == h0, turned_to=v)
        # keep it
        t1 = time.time(); tile.first.scroll_into_view_if_needed(); tile.first.click(); a.w(400); q0 = ask(0)
        if q0: did('the question, answered no', a.whole() == orig and hist() == h0, question=q0); shot('3-asked'); tile.first.click(); a.w(400); shot('3-asked'); ask(1)
        r1 = row(); ids1 = r1.get(rid, []); doors1 = {k: o['door'] for k, o in a.st('wins').items() if o.get('door')}; did(f'{n0} to {n1}', len(ids1) == n1 and set(ids1) <= set(ids0) if n1 < n0 else len(ids1) == n1 and set(ids0) <= set(ids1), ids=ids1, gone=[i for i in ids0 if i not in ids1], entrances_kept=doors1 == doors0, other_rows_same={k: v for k, v in r1.items() if k != rid} == {k: v for k, v in r0.items() if k != rid}, note=a.ev("document.querySelector('.ev-under #evO, .ev-under')?.innerText.match(/Runs into[^\\n]*/)?.[0] || ''")); shot('4-kept'); after = a.whole()
        # later edits on the same row, by the knob and by typing
        sel = a.ids(); w0 = {i: a.st('wins')[i] for i in ids1}; k = p.locator('.tac').get_by_role('slider', name='Head', exact=True); now = a.st('wins')[ids1[0]]['head']; k.focus(); a.key('ArrowDown'); a.w(500); ask(1); w1 = {i: a.st('wins').get(i) for i in ids1}; did('later: lower every head by the knob', all(w1.values()) and all(w1[i]['head'] < w0[i]['head'] for i in ids1 if w0[i]['head'] == now), was=now, now=w1[ids1[0]]['head'] if w1[ids1[0]] else None)
        k = p.locator('.tac').get_by_role('slider', name='Width', exact=True); wi = a.st('wins')[ids1[0]]['width'] * 6; k.focus(); a.key('Enter'); p.keyboard.type(f'{wi - 8:g}"'); a.key('Enter'); a.w(600); ask(1); w2 = a.st('wins'); did('later: type a width', all(i in w2 for i in ids1) and abs(w2[ids1[0]]['width'] * 6 - (wi - 8)) < .1, was=wi, now=round(w2[ids1[0]]['width'] * 6, 2)); shot('5-later')
        lost = [i for i in ids1 if cuts().get(i) is False]
        if n1 < 8 and lost:      # a partition stands behind one: move the partition on the plan, by dragging, and that opening is cut again
            p.click('#sBack'); a.w(600); a.key('Escape'); a.key('0'); a.w(300); x, y, i = a.ev("i => { const o = __rg.state.wins[i], z = __rg.state.walls[o.wall], m = z.x1 + (z.x2 > z.x1 ? 1 : -1) * (o.s + o.width / 2); return Object.values(__rg.state.walls).filter(w => w.x1 === w.x2 && Math.abs(w.x1 - m) < o.width).map(w => [w.x1, (w.y1 + w.y2) / 2, w.id])[0]; }", lost[0]); a.drag((x, y), (x + 14, y)); ask(1); did('later: drag the partition aside', all(cuts().get(i) for i in ids1) and a.st('walls')[i]['x1'] > x + 8, partition=i, moved_cells=a.st('walls')[i]['x1'] - x, cut_again=lost); shot('5b-partition')
        final = a.whole(); h1 = hist()
        for _ in range(h1 - h0): a.key('Meta+z')
        a.w(400); did('undo all', a.whole() == orig, steps=h1 - h0); [a.key('Meta+Shift+z') for _ in range(h1 - h0)]; a.w(400); did('redo all', a.whole() == final and list(row().get(rid, [])) == ids1)
        (p.click('#sBack') if p.locator('#sBack').count() and p.is_visible('#sBack') else a.key('1')); a.w(600); a.key('Escape'); a.key('0'); end = both(); shot('6-plan'); did('after', True, levels=[[sum(x['cut'].values()), len(x['cut']), len(x['red'])] for x in end], red=[sorted(set(x['red']))[:3] for x in end])
        a.key('3'); a.w(1500); wh = p.locator('.tac').get_by_role('switch', name='Whole building')
        if wh.count() and wh.get_attribute('aria-checked') != 'true': wh.click(); a.w(1200)
        shot('7-3d'); a.key('1'); a.w(500); ifc('after')
        p.click('#sJob'); a.w()
        with p.expect_download() as d: p.click('#mSave')
        f = OUT / f'{name}-after.json'; d.value.save_as(f); m1 = heap(); err = list(a.errors); a.reset(ops=None); p = a.p; empty = a.n('walls'); opened(f); did('save, start empty, open again', empty == 0 and a.whole() == final and list(row().get(rid, [])) == ids1, bytes=f.stat().st_size); ifc('reopened'); shot('8-reopened'); did('no page errors', not err and not a.errors, errors=(err + a.errors)[:2]); did('memory, MB', True, after_opening=m0, after_all=m1)
        (OUT / f'{name}.result.json').write_text(json.dumps({'file': Path(file).name, 'log': log, 'before': first, 'after': end, 'ids': [ids0, ids1], 'row': rid, 'doors': [doors0, doors1]}, indent=1)); b.close()
finally: srv.terminate()
print(sum(x['ok'] for x in log), 'of', len(log), 'steps')
