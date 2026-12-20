"""BAY-04: does the elevation show a hole only where the wall is really cut? Real mouse and keyboard only (user.py lint); reads only to compare.
  OUT=folder python tests/bench/bay04.py NAME FROM TO [WIDTH]    on OUT/NAME.json, the straight row with FROM in it; WIDTH is typed as a later edit
Holes are counted from the elevation's own pixels: in a band of rows, the most runs of see-through pixels with wall on both sides."""
import json, sys
from pathlib import Path
here = Path(__file__).parent; argv = sys.argv; sys.argv = [argv[0], 'none']
exec(compile((here / 'bay01.py').read_text().split('\ntry:\n')[0], str(here / 'bay01.py'), 'exec')); sys.argv = argv
lint(__file__)
HOLES = """() => { const c = document.querySelector('#evC'); if (!c) return null; const x = c.getContext('2d'), W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data, a = (i, j) => d[(j * W + i) * 4 + 3];
  // a run counts when it is at least 4 px wide, with wall at least 6 px wide on both sides: thin lines drawn across a hole (outlines, dashed walls) do not split it
  const rows = []; for (let j = 0; j < H; j += 2) { const r = []; let i = 0; while (i < W) { const o = a(i, j) > 200; let e = i; while (e < W && (a(e, j) > 200) === o) e++; r.push([o, e - i]); i = e; }
    const m = []; for (const [o, n] of r) { if (m.length && (m[m.length - 1][0] === o || (o && n < 6) || (!o && n < 4))) m[m.length - 1][1] += n; else m.push([o, n]); }
    const grey = (i) => { const p = (j * W + Math.max(0, Math.min(W - 1, i))) * 4; return Math.abs(d[p] - 221) + Math.abs(d[p + 1] - 219) + Math.abs(d[p + 2] - 213) < 30; };      // the wall's own colour, #dddbd5
    let k = 0, x = 0; for (let q = 0; q < m.length; q++) { if (q > 0 && q < m.length - 1 && !m[q][0] && m[q - 1][0] && m[q + 1][0] && grey(x - 6) && grey(x + m[q][1] + 6)) k++; x += m[q][1]; } rows.push([j, k]); }
  const w = rows.filter(([j]) => { for (let i = 0; i < W; i++) if (a(i, j) > 200) return true; return false; }), top = w[0][0], bot = w[w.length - 1][0], mid = (top + bot) / 2;
  const most = (f) => Math.max(0, ...w.filter(([j]) => f(j)).map(([, k]) => k)); return { any: most(() => true), lower: most((j) => j > mid), upper: most((j) => j <= mid), drawn: c.dataset.cut ? JSON.parse(c.dataset.cut) : null }; }"""
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); pg = u.p
        name, n0, n1 = argv[1], int(argv[2]), int(argv[3]); width = argv[4] if len(argv) > 4 else None; R = {'name': name, 'from': n0, 'to': n1}; opened(u, OUT / f'{name}.json')
        def enter():
            free(u); s = u.state(); r = next(r for r in s['rows'].values() if (lambda w: w['y1'] == w['y2'])(s['walls'][r['wall']])); w = s['walls'][r['wall']]; o = next(o for o in s['wins'].values() if o.get('row') == r['id'] and o['i'] == 1); m = o['s'] + o['width'] / 2
            p = (w['x1'] + m * (1 if w['x2'] > w['x1'] else -1), w['y1']); near(u, p, 8); u.click(*p); pg.wait_for_timeout(250); u.key('i'); pg.wait_for_timeout(800); return r['id'], r['wall']
        rid, wid = enter()
        def M(t):
            """what the elevation draws, and what plan, 3D and IFC cut (the analysis they are all made from), on this level and the next"""
            pg.wait_for_timeout(450); h = u.read(HOLES); s = u.read("window.__rg.preview ? 'preview' : 'state'")
            A = u.read(f"""(() => {{ const g = window.__rg, A = g.preview ? g.preview.A : g.A, S = g.preview ? g.preview.s : g.state; const mine = (A.wins || []).filter(w => !w.virtual && S.wins[w.id] && S.wins[w.id].wall === '{wid}');
              return {{ n: mine.length, cut: mine.filter(w => w.valid).length}}; }})()""")
            r = {'from': s, 'openings': A['n'], 'cut here (plan, 3D, IFC)': A['cut'], 'holes drawn, most in a row of pixels': h['any'], 'holes drawn, lower half': h['lower'], 'holes drawn, upper half': h['upper'], 'renderer says': h['drawn']}
            R[t] = r; print(t, json.dumps(r)[:400], flush=True); return r
        def upper(t):
            """Level 2's cuts of the openings coming up from this row, read on Level 2 (the elevation is closed and opened again)"""
            if len(levels(u)) < 2: return
            if pg.locator('#evX').count(): u.css('#evX')
            free(u); level(u, 1); R[t]['cut on Level 2 (plan, 3D, IFC)'] = u.read(f"window.__rg.A.wins.filter(w => w.from && w.id.startsWith('up:{rid}-')).map(w => w.valid).filter(Boolean).length")
            R[t]['openings from Level 1 on Level 2'] = u.read(f"window.__rg.A.wins.filter(w => w.from && w.id.startsWith('up:{rid}-')).length"); level(u, 0); enter(); print('   L2', R[t].get('cut on Level 2 (plan, 3D, IFC)'), flush=True)
        def shot(t): pg.locator('#elev').screenshot(path=str(OUT / f'{name}-{t}-elev.png'))
        M('1 before'); shot('1-before'); upper('1 before'); card = f'[data-n="{n1}"]'; pg.locator(card).scroll_into_view_if_needed(); pg.hover(card); M('2 pointing (preview)'); shot('2-pointing')
        u.key('Escape'); M('3 Esc, pointer still'); pg.mouse.move(700, 120); pg.wait_for_timeout(200)
        if not pg.locator('#evC').count(): enter()
        pg.locator(card).scroll_into_view_if_needed(); u.css(card); pg.mouse.move(700, 120); M('4 kept'); shot('4-kept'); pg.screenshot(path=str(OUT / f'{name}-4-kept-window.png')); upper('4 kept')
        if width:
            pg.fill('[data-f=width]', width); pg.press('[data-f=width]', 'Enter'); M('5 later edit: width ' + width); shot('5-edited'); u.css('#bUndo'); M('6 undo the later edit')
        u.css('#bUndo'); M('7 undo'); u.css('#bRedo'); M('8 redo')
        u.css('#evX'); free(u); saved(u, f'{name}-b4.json'); u.css('#b3d'); pg.wait_for_timeout(1500); pg.screenshot(path=str(OUT / f'{name}-8-3d.png')); u.css('#b3d'); pg.wait_for_timeout(400)
        u2 = window(b); u, pg = u2, u2.p; opened(u, OUT / f'{name}-b4.json'); enter(); M('9 reopened'); shot('9-reopened'); upper('9 reopened'); u.css('#evX'); free(u)
        u.css('#bIfc'); pg.wait_for_selector('#ifcDlg')
        with pg.expect_download(timeout=60000) as d: u.css('#ifcGo')
        d.value.save_as(OUT / f'{name}-b4-reopened-L1.ifc')
        R['errors'] = u.errors; R['blocked'] = sorted(set(blocked)); (OUT / f'{name}.b4.json').write_text(json.dumps(R, indent=1)); b.close()
finally: srv.terminate()
