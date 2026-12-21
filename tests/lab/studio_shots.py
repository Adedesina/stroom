"""Pictures and recordings of the Floating Studio and the Glass Lab, beside the first lab and beside the owner's references.
   ~/.venvs/stroom-e2e/bin/python tests/lab/studio_shots.py <port> [folder with the references]"""
import base64, os, pathlib, shutil, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8801'; REF = sys.argv[2] if len(sys.argv) > 2 else None; URL = f'http://localhost:{PORT}/lab/index.html'
OUT = 'docs/design-lab/studio'; os.makedirs(OUT, exist_ok=True); FF = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'; T = tempfile.mkdtemp()
Z = "() => { const e = lab.ed, b = e.bounds(); e.view = { scale: 7.2, ox: -(b[0] - 2) * 7.2, oy: -(b[1] - 3) * 7.2 }; e.stale = true; e.paint(); }"
BED = "() => { const e = lab.ed, p = e.pieces.filter((q) => /^bed/.test(q.asset || q.type || q.k || '')).sort((a, b) => a.x + a.y - b.x - b.y)[0] || e.pieces[3]; e.select({ kind: 'piece', id: p.id }); }"
def mid(g, sel, i=0): q = g.locator(sel).nth(i).bounding_box(); return q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
def img(p): return 'data:image/%s;base64,' % ('png' if str(p).endswith('png') else 'jpeg') + base64.b64encode(open(p, 'rb').read()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu'])
    def page(hash, w=1440, h=900, s=2):
        g = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=s).new_page(); g.on('pageerror', lambda e: print('ERROR', hash, e)); g.goto(f'{URL}#{hash}')
        g.wait_for_function('window.lab && lab.show' if hash.startswith('glass') else 'window.lab && lab.home && lab.ed.A', timeout=30000); g.wait_for_timeout(900); return g
    def snap(g, n, clip=None, ms=700): g.wait_for_timeout(ms); f = f'{T}/{n}.png'; g.screenshot(path=f, **({'clip': clip} if clip else {})); return f
    # a sheet: rows of pictures with a few words over each
    def sheet(name, rows, w=760, gap=18, cols=None):
        g = b.new_page(viewport={'width': 100, 'height': 100}, device_scale_factor=1); n = cols or max(len(r) for r in rows)
        cell = lambda c: f'<figure><figcaption>{c[0]}</figcaption><img src="{img(c[1])}" style="{c[2] if len(c) > 2 else ""}"></figure>'
        g.set_viewport_size({'width': n * w + (n + 1) * gap, 'height': 800}); g.set_content(f'<style>body{{margin:{gap}px;background:#fff;font:500 17px "Helvetica Neue",sans-serif;color:#111}}div{{display:grid;grid-template-columns:repeat({n},{w}px);gap:{gap}px;margin-bottom:{gap}px;align-items:start}}figure{{margin:0}}img{{width:100%;display:block}}figcaption{{margin:0 0 8px}}</style>' + ''.join('<div>' + ''.join(map(cell, r)) + '</div>' for r in rows))
        g.wait_for_timeout(500); g.screenshot(path=f'{OUT}/{name}.jpg', type='jpeg', quality=88, full_page=True); g.close(); print(name)

    # 1 before and after: the same view in both
    R = []
    for dark in (0, 1):
        got = {}
        for k, hash in (('First lab', 'concept-a'), ('Now', 'studio-before')):
            g = page(hash); g.evaluate(f'lab.setDark({str(bool(dark)).lower()})'); g.evaluate(Z); L = [snap(g, f'{k}{dark}rest')]
            g.keyboard.press('p'); g.mouse.move(720, 300); L.append(snap(g, f'{k}{dark}lib')); g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.evaluate(BED); L.append(snap(g, f'{k}{dark}bed')); g.evaluate('lab.ed.select(null)')
            if k == 'First lab': g.context.close(); g = page('concept-c'); g.evaluate(f'lab.setDark({str(bool(dark)).lower()})'); g.evaluate(Z); g.wait_for_timeout(400)      # only its third concept had tools at the pointer
            g.mouse.click(560, 500, button='right'); L.append(snap(g, f'{k}{dark}dial', {'x': 360, 'y': 320, 'width': 400, 'height': 250})); got[k] = L; g.context.close()
        for i, t in enumerate(('at rest', 'furniture', 'a bed selected', 'tools at the pointer, over walls')): R.append([(f'{k}: {t}' + (' (Canvas First)' if i == 3 and k == 'First lab' else ''), got[k][i]) for k in got])
    sheet('before-after-light', R[:4], 900); sheet('before-after-dark', R[4:], 900)

    # 2 the material on every ground, and beside what it replaces
    g = page('glass', 1292, 760); C = {'x': 208, 'y': 0, 'width': 792, 'height': 760}
    G = [('Dense plan', 'plan'), ('Blank paper', 'paper'), ('Coloured diagram', 'diagram'), ('Aerial photo', 'aerial'), ('Render, day', 'render'), ('Render, night', 'night'), ('Dark drawing', 'dark')]
    near = "() => { const e = lab.ground.ed; if (e && !e.cv.hidden) { const b = e.bounds(); e.view = { scale: 3.1, ox: -(b[0] + 8) * 3.1, oy: -(b[1] + 8) * 3.1 }; e.stale = true; e.paint(); } }"
    for mode, name in (('free', 'glass-grounds'), ('beside', 'glass-old-and-new')):
        g.evaluate(f"lab.set('{mode}')"); L = []
        for t, k in G: g.evaluate(f"lab.show('{k}')"); g.wait_for_timeout(500); g.evaluate(near); L.append((t, snap(g, f'{mode}-{k}', C)))
        sheet(name, [L[:4], L[4:]], 620)
    # 3 beside the references
    if REF:
        def lens(k, ink, sel, pad=26): g.evaluate("lab.set('free')"); g.evaluate(f"lab.load({{ mode: '{ink}' }})"); g.evaluate(f"lab.show('{k}')"); g.wait_for_timeout(500); g.evaluate(near); q = g.locator(sel).bounding_box(); return snap(g, f'ref-{k}-{ink}-{sel[1:]}', {'x': q['x'] - pad, 'y': q['y'] - pad, 'width': q['width'] + 2 * pad, 'height': q['height'] + 2 * pad})
        s = page('studio-before'); s.evaluate(Z); s.mouse.move(700, 300); q = s.locator('.dock').bounding_box(); K = {'x': q['x'] - 30, 'y': q['y'] - 26, 'width': q['width'] + 60, 'height': q['height'] + 44}; day = snap(s, 'ref-day', K); s.evaluate('lab.setDark(true)'); dusk = snap(s, 'ref-dusk', K); s.context.close(); r = lambda n: f'{REF}/{n}.png'
        sheet('beside-references', [[('Reference', r('1c')), ('Stroom, light mode', day)], [('Reference', r('n8'), 'height:520px;object-fit:cover'), ('Stroom, dark mode', dusk)], [('Reference', r('2c'), 'height:520px;object-fit:cover'), ('Stroom, over a render at night', lens('night', 'light', '.padf'))], [('Reference', r('3c')), ('Stroom, over a coloured diagram', lens('diagram', 'dark', '.pads'))], [('Reference', r('4c'), 'height:760px;object-fit:cover'), ('Stroom, the pointer tools over a render', lens('render', 'light', '.lens-dial'))], [('Reference', r('n5')), ('Stroom, over a render', lens('render', 'light', '.pads'))], [('Reference', r('n6'), 'height:760px;object-fit:cover;object-position:50% 45%'), ('Stroom, what is selected, over a render at night', lens('night', 'light', '.padt'))], [('Reference ("Clear" is the one asked for)', r('n7')), ('Stroom, over an aerial photo', lens('aerial', 'light', '.padt'))]], 760)
    g.context.close()

    # 4 recordings: the frames the browser showed, each with its own time
    def record(g, name, act):
        s = g.context.new_cdp_session(g); F = []
        def got(e): F.append((e['metadata']['timestamp'], e['data'])); s.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
        s.on('Page.screencastFrame', got)
        g.evaluate("() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:999;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgba(127,128,127,.35);box-shadow:0 0 0 1.5px #fff,0 0 0 2.5px rgba(0,0,0,.5);pointer-events:none;left:-40px;top:0'; document.body.append(d); addEventListener('pointermove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true); }")
        s.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'maxWidth': 1440, 'maxHeight': 900}); act(g); s.send('Page.stopScreencast'); L = []
        for i, (t, data) in enumerate(F): open(f'{T}/r{i:05}.jpg', 'wb').write(base64.b64decode(data)); L.append(f"file '{T}/r{i:05}.jpg'\nduration {max(0.001, (F[i + 1][0] if i + 1 < len(F) else t + 0.5) - t):.4f}")
        open(f'{T}/l.txt', 'w').write('\n'.join(L)); subprocess.run([FF, '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{T}/l.txt', '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'{OUT}/{name}.mp4'], check=True); print(name, len(F), 'frames'); g.context.close()
    P = [720, 300]
    def go(g, x, y, ms=420):
        n = max(2, ms // 16)
        for i in range(1, n + 1): u = i / n; u = u * u * (3 - 2 * u); g.mouse.move(P[0] + (x - P[0]) * u, P[1] + (y - P[1]) * u); g.wait_for_timeout(12)
        P[:] = [x, y]
    def use(g):
        w = g.wait_for_timeout; g.evaluate(Z); w(700); go(g, 720, 560); g.mouse.down(); go(g, 420, 330, 1200); go(g, 720, 560, 1200); g.mouse.up(); w(300)
        go(g, *mid(g, '.dock .t', 3)); w(200); g.mouse.down(); g.mouse.up(); w(700); go(g, *mid(g, '.shelf .pc', 3), 600); g.mouse.down(); g.mouse.up(); go(g, 440, 620, 800); g.keyboard.press('r'); w(350); g.mouse.down(); g.mouse.up(); w(500); g.keyboard.press('Escape'); w(200); g.keyboard.press('Escape'); w(400)
        g.evaluate(BED); w(1100); g.keyboard.press('Escape'); w(200); go(g, 560, 500); g.mouse.click(560, 500, button='right'); w(700); go(g, 560, 455, 350); w(600); g.keyboard.press('Escape'); w(300)
        g.keyboard.press('/'); w(300); g.keyboard.type('dark', delay=90); w(500); g.keyboard.press('Enter'); w(1100); g.keyboard.press('p'); w(1100); g.keyboard.press('Escape'); w(400); g.keyboard.press('\\'); w(1000); g.keyboard.press('Escape'); w(800)
    def glide(g):
        for k in ('plan', 'diagram', 'aerial', 'night'):
            g.evaluate(f"lab.show('{k}')"); g.wait_for_timeout(350); g.evaluate(near); q = g.locator('.lens-dial').bounding_box(); x, y = q['x'] + q['width'] / 2, q['y'] + q['height'] - 12; P[:] = [x, y]; g.mouse.move(x, y); g.wait_for_timeout(300); g.mouse.down(); go(g, x + 250, y - 60, 1300); go(g, x + 60, y + 60, 1100); go(g, x, y, 800); g.mouse.up(); g.evaluate('lab.move(true)'); g.wait_for_timeout(2400); g.evaluate('lab.move(false)')
    record(page('studio-before', s=1), 'in-use', use); record(page('glass', s=1), 'glass-moving', glide); b.close()
shutil.rmtree(T)
