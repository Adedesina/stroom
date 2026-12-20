"""The ten states of each concept, and recordings of each in use. Real mouse and keys wherever a person would use them.
   ~/.venvs/stroom-e2e/bin/python tests/lab/shots.py [a b c]"""
import base64, os, shutil, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
OUT = 'docs/design-lab/shots'; os.makedirs(OUT, exist_ok=True); FF = shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg'
WHICH = sys.argv[1:] or ['a', 'b', 'c']
def mid(g, sel, i=0): q = g.locator(sel).nth(i).bounding_box(); return q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
ELEV = "() => { const e = lab.ed, o = e.shown().list[%d]; return [e.ev.x0 + (o.s + o.width / 2) * 6 * e.ev.k, e.ev.y0 - 60 * e.ev.k]; }"
# a point of the plan with no furniture and no wall under it, to take hold of the view itself
FREE = "() => { const e = lab.ed; for (let y = 320; y < 560; y += 12) for (let x = 560; x < 960; x += 12) if ([[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]].every(([a, b]) => !e.hit({ x: x + a, y: y + b }))) return [x, y]; return [720, 400]; }"
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu'])
    for k in WHICH:
        def fresh(scale=2):
            c = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=scale); g = c.new_page(); g.on('pageerror', lambda e: print('ERROR', k, e)); g.goto(f'http://localhost:8797/lab/index.html#concept-{k}'); g.wait_for_function('window.lab && lab.home && lab.ed.A'); g.wait_for_timeout(500); return g
        def shot(g, name): g.wait_for_timeout(700); g.screenshot(path=f'{OUT}/{k}-{name}.jpg', type='jpeg', quality=84); print(k, name)
        def arched(g, i=3): g.evaluate("() => lab.run('elevation')"); g.wait_for_timeout(500); g.mouse.click(*g.evaluate(ELEV % i)); g.wait_for_timeout(400)
        g = fresh(); g.evaluate('() => lab.ed.blank()'); shot(g, '01-empty'); g.context.close()
        g = fresh(); g.evaluate('() => lab.ed.fit([40, 60, 174, 144])'); shot(g, '02-dense')
        g.keyboard.press('p'); g.wait_for_timeout(300); g.evaluate('() => lab.lib.show("")'); shot(g, '03-library')
        g.locator('.find').fill('lounge'); g.wait_for_timeout(250); g.mouse.click(*mid(g, '.lib .pc', 0)); t = g.evaluate('() => lab.ed.px([53, 87])'); g.mouse.move(t[0] - 30, t[1] - 20, steps=6); g.keyboard.press('r'); g.mouse.move(*t, steps=3); shot(g, '04-placing'); g.context.close()
        g = fresh(); g.evaluate("() => { const e = lab.ed, w = e.state.walls.wrd0lvi; e.fit([w.x2 - 22, w.y1 - 14, w.x1 + 40, w.y2 + 18]); e.select({ kind: 'wall', id: w.id }); }"); shot(g, '05-curved-wall'); g.context.close()
        g = fresh(); arched(g); g.mouse.move(720, 60); shot(g, '06-arched-opening')
        t = mid(g, '.hd[aria-label^=Crown]'); g.mouse.move(*t); g.mouse.down(); g.mouse.move(t[0], t[1] + 22, steps=8); shot(g, '07-elevation-edit'); g.mouse.up(); g.keyboard.press('Meta+z'); g.wait_for_timeout(300)
        if not g.locator('.way[data-n="6"]').count(): g.evaluate('() => lab.distribute?.()'); g.wait_for_timeout(400)
        g.mouse.move(*mid(g, '.way[data-n="6"]')); shot(g, '08-facade-preview'); g.context.close()
        g = fresh(); g.evaluate('() => { lab.setDark(true); lab.ed.fit([40, 60, 174, 144]); }'); g.keyboard.press('p'); g.wait_for_timeout(300); g.evaluate('() => lab.lib.show("")'); shot(g, '09-dark'); g.context.close()
        g = fresh(); g.evaluate("() => { lab.ed.fit([62, 60, 170, 128]); }"); g.keyboard.press('p'); g.wait_for_timeout(400); q = g.evaluate(FREE); g.mouse.move(*q); g.mouse.down(); g.mouse.move(q[0] - 70, q[1] - 60, steps=10); shot(g, '10-moving-behind'); g.mouse.up(); g.context.close()

        # the recording: frames as the browser shows them, each with its own time
        g = fresh(1); s = g.context.new_cdp_session(g); F = []
        def got(e): F.append((e['metadata']['timestamp'], e['data'])); s.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
        s.on('Page.screencastFrame', got)
        # a pointer to see, since a recording has none
        g.evaluate("() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:999;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgba(17,18,17,.28);box-shadow:0 0 0 1.5px #fff;pointer-events:none;left:-40px;top:0'; document.body.append(d); addEventListener('pointermove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true); addEventListener('pointerdown', () => (d.style.scale = .7), true); addEventListener('pointerup', () => (d.style.scale = 1), true); }")
        s.send('Page.startScreencast', {'format': 'jpeg', 'quality': 80, 'maxWidth': 1440, 'maxHeight': 900}); P = [720, 300]
        def go(x, y, ms=420):
            n = max(2, ms // 16)
            for i in range(1, n + 1): u = i / n; u = u * u * (3 - 2 * u); g.mouse.move(P[0] + (x - P[0]) * u, P[1] + (y - P[1]) * u); g.wait_for_timeout(12)
            P[:] = [x, y]
        g.evaluate('() => lab.ed.fit([40, 60, 174, 144])'); q = g.evaluate(FREE); go(*q); g.mouse.down(); go(q[0] - 150, q[1] - 80, 800); go(q[0], q[1], 800); g.mouse.up(); g.wait_for_timeout(300)
        g.keyboard.press('p'); g.wait_for_timeout(500); go(*mid(g, '.tray .pc, .lib .pc', 1)); g.wait_for_timeout(250); g.mouse.down(); g.mouse.up(); go(660, 330, 700); g.keyboard.press('r'); g.wait_for_timeout(350); g.mouse.down(); g.mouse.up(); g.wait_for_timeout(600); g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.wait_for_timeout(300)
        g.evaluate("() => lab.run('elevation')"); g.wait_for_timeout(500); go(*g.evaluate(ELEV % 3)); g.mouse.down(); g.mouse.up(); g.wait_for_timeout(500)
        t = mid(g, '.hd[aria-label^=Crown]'); go(*t); g.mouse.down(); go(t[0], t[1] + 34, 700); go(t[0], t[1] + 3, 600); g.mouse.up(); g.wait_for_timeout(300); g.keyboard.press('Meta+z')
        if not g.locator('.way[data-n="6"]').count(): g.evaluate('() => lab.distribute?.()'); g.wait_for_timeout(400)
        for n in (7, 6, 5, 4):
            if g.locator(f'.way[data-n="{n}"]').count(): g.locator(f'.way[data-n="{n}"]').scroll_into_view_if_needed(); go(*mid(g, f'.way[data-n="{n}"]'), 260); g.wait_for_timeout(420)
        g.mouse.down(); g.mouse.up(); g.wait_for_timeout(700); g.keyboard.press('Escape'); g.wait_for_timeout(900); s.send('Page.stopScreencast')
        with tempfile.TemporaryDirectory() as d:
            L = []
            for i, (t, data) in enumerate(F): open(f'{d}/{i:05}.jpg', 'wb').write(base64.b64decode(data)); L.append(f"file '{d}/{i:05}.jpg'\nduration {max(0.001, (F[i + 1][0] if i + 1 < len(F) else t + 0.5) - t):.4f}")
            open(f'{d}/l.txt', 'w').write('\n'.join(L)); subprocess.run([FF, '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{d}/l.txt', '-vf', 'fps=30,scale=1440:-2', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f'docs/design-lab/shots/{k}-in-use.mp4'], check=True)
        print(k, 'recording', len(F), 'frames'); g.context.close()
    b.close()
