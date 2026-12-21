"""Try and fail: the owner's reference (piers that open out at the top and carry a ledge round a rounded corner) with the tools Stroom has today.
Mouse and keyboard only, recorded. The pointer and the captions in the video are drawn over the page and touch nothing in it.
IN=hotel.json OUT=folder python tests/bench/flare_try.py"""
import base64, math, os, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; OUT = Path(os.environ['OUT']); PORT = int(os.environ.get('PORT', 8871)); AT = (32, 74); B = 27.2; OFF = 12; QUICK = os.environ.get('QUICK')
srv = subprocess.Popen([sys.executable, 'tools/serve.py', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
OVER = """() => { const c = document.createElement('div'); c.id = 'recDot'; c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:rgba(208,64,44,.55);border:2px solid #fff;box-shadow:0 0 4px #0006;z-index:99999;pointer-events:none';
  const t = document.createElement('div'); t.id = 'recCap'; t.style.cssText = 'position:fixed;left:50%;top:138px;transform:translateX(-50%);background:#111;color:#fff;font:600 21px/1.3 Helvetica,Arial,sans-serif;padding:11px 20px;border-radius:10px;z-index:99998;pointer-events:none;max-width:760px;text-align:center';
  document.documentElement.append(c, t); addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => { c.style.background = '#d0402c'; setTimeout(() => c.style.background = 'rgba(208,64,44,.55)', 180); }, true); }"""
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); cx = b.new_context(viewport={'width': 1440, 'height': 900}); pg = cx.new_page(); u = User(pg, OUT); T0 = time.time()
        pg.goto(f'http://127.0.0.1:{PORT}/?old'); pg.wait_for_function('window.__rg && window.__rg.A'); pg.set_input_files('#file', os.environ['IN']); pg.wait_for_timeout(3500); u.read(OVER); mark = []
        # the recording: the browser's own frames, each with its time, put together by the ffmpeg already on this computer
        FR = OUT / 'frames'; FR.mkdir(parents=True, exist_ok=True); shots = []; cdp = cx.new_cdp_session(pg)
        def frame(e): f = FR / f'{len(shots):05d}.jpg'; f.write_bytes(base64.b64decode(e['data'])); shots.append((e['metadata']['timestamp'], f)); cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
        cdp.on('Page.screencastFrame', frame); cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 88, 'maxWidth': 1440, 'maxHeight': 900})
        def cap(t, hold=1500): u.read('(t) => { document.getElementById("recCap").textContent = t; }', t); mark.append((round(time.time() - T0, 1), t)); pg.wait_for_timeout(200 if QUICK else hold)
        on = lambda x, y: (x + AT[0], y + AT[1])
        def near(p, sc):
            for _ in range(60):
                s = u.scale(); r = math.log(sc / s)
                if abs(r) < .06: break
                pg.mouse.move(700, 440); pg.mouse.wheel(0, math.copysign(max(40, min(400, abs(r) / .0015)), -r))
                if u.scale() == s: break
            for _ in range(40):
                x, y = u.scr(*p)
                if 400 < x < 1020 and 220 < y < 700: return
                pg.mouse.move(700, 440); pg.mouse.wheel((x - 700) or 1, y - 440)
        free = lambda: (u.key('Escape'), u.key('Escape'), u.key('v'))
        def level(i): free(); u.css(f'[data-level="{u.read("window.__rg.project.levelOrder")[i]}"]'); pg.wait_for_timeout(400)
        def kind(k, t):
            if u.read('window.__rg.ui.wallKind || "wall"') != k: u.css(f'[data-dk="{k}"]')
            if t and u.read('document.getElementById("dkT").value') != f'{t:g}': pg.fill('#dkT', f'{t:g}'); pg.press('#dkT', 'Enter')
        def line(x, y, text, k='wall', t=None, sc=9):
            if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
            kind(k, t); near(on(x, y), sc); u.click(*on(x, y)); u.type(text); u.key('Enter'); pg.wait_for_timeout(250 if QUICK else 350); u.key('Escape')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')
        turned = []
        def look(hold):
            """the whole building in 3D, turned down to near street height by dragging, as anyone can"""
            if not u.read('window.__rg.ui.in3d'): u.css('#b3d'); pg.wait_for_timeout(1200)
            if not u.read('document.getElementById("bWhole").classList.contains("on")'): u.css('#bWhole'); pg.wait_for_timeout(900)
            pg.wait_for_timeout(700)
            if not turned:      # the view is kept from one look to the next
                turned.append(1); pg.mouse.move(690, 560, steps=8); pg.mouse.down(); pg.mouse.move(690, 512, steps=24); pg.mouse.up(); pg.wait_for_timeout(300)
                for _ in range(2): pg.mouse.wheel(0, -160); pg.wait_for_timeout(160)
            pg.wait_for_timeout(hold)
        def flat(): u.css('#b3d'); pg.wait_for_timeout(600)
        red = lambda: u.read('window.__rg.A.checks.filter(c => c.kind === "geometry").map(c => c.msg)')
        cap('The hotel now: the arches are cut in a flat wall', 400); look(2200); u.shot('a-start'); flat()
        free(); level(0)
        cap('1. Give every pier some depth: a thick wall, 3 ft wide, standing 2 ft out')
        S_ = [i * B - 1 for i in range(1, 10)]
        fast = []
        def piers():
            for k, x in enumerate(S_):
                if k == 3: fast.append([time.time(), 0]); u.read('() => { document.getElementById("recCap").textContent += " (sped up)"; }')
                line(round(x * 2) / 2, 271, "2'<270", 'wall', 36)
            for y in S_: line(-1, round(y * 2) / 2, "2'<180", 'wall', 36)
            fast[-1][1] = time.time()
        u.step('piers, level 1', piers); print(red()); cap('2. The same piers on Level 2'); level(1); u.step('piers, level 2', piers); print(red())
        cap('Look: the piers stand out now, but they go straight up', 300); look(3000); u.shot('b-piers'); flat()
        cap('3. The ledge: a level on top with only a railing round its edge, 6 ft out'); u.css('#lvAdd'); pg.wait_for_timeout(500); free(); u.key('Meta+a'); u.key('Delete'); pg.wait_for_timeout(300)
        def ledge():
            R = OFF
            line(0, 270 + R, "135'<0", 'guard', None, 6); line(270, 270 + R, f"{(270 + R) / 2:g}'<90", 'guard', None, 6); line(270, 0, f"{(270 + R) / 2:g}'<180", 'guard', None, 6); line(-R, 0, "135'<270", 'guard', None, 6)
            cap('4. Round the corner with the curve tool'); u.key('c'); kind('guard', None); near(on(-5, 277), 16); q = R * math.sqrt(.5)
            u.click(*on(-R, 270)); pg.wait_for_timeout(500); pg.keyboard.down('Alt'); u.click(*on(-q, 270 + q)); pg.keyboard.up('Alt'); pg.wait_for_timeout(500); u.click(*on(0, 270 + R)); u.key('Enter'); u.key('Escape'); return u.read('Object.values(window.__rg.state.walls).map(w => [w.kind, w.x1, w.y1, w.x2, w.y2].join(" "))')
        u.step('ledge', ledge); free(); pg.wait_for_timeout(700); u.shot('c-ledge-plan'); print(red())
        cap('The best today\'s tools can do', 300); look(3500); u.shot('d-best'); pg.mouse.move(690, 560, steps=8); pg.mouse.down(); pg.mouse.move(690, 548, steps=16); pg.mouse.up()
        for _ in range(4): pg.mouse.wheel(0, -160); pg.wait_for_timeout(220)
        pg.wait_for_timeout(1500); u.shot('e-close')
        cap('What is missing: the curve where each pier opens out to carry the ledge', 4500)
        if os.environ.get('GOAL'):      # the goal, laid over the page for the end of the video
            u.read('(d) => { const i = new Image(); i.src = d; i.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;object-fit:cover;z-index:99997"; document.documentElement.append(i); }', 'data:image/png;base64,' + base64.b64encode(Path(os.environ['GOAL']).read_bytes()).decode()); cap('The goal: a sketch, not made in Stroom yet', 5000)
        print('errors', u.errors); print(mark); cdp.send('Page.stopScreencast'); lst = OUT / 'frames.txt'
        with open(lst, 'w') as f:
            for (t, q), n in zip(shots, shots[1:] + [(shots[-1][0] + 2, None)]): f.write(f"file '{q}'\nduration {max(.002, (n[0] - t) / (5 if any(a < t < z for a, z in fast) else 1)):.4f}\n")
            f.write(f"file '{shots[-1][1]}'\n")
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(lst), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '21', '-movflags', '+faststart', str(OUT / 'raw.mp4')], check=True); print('frames', len(shots)); cx.close(); b.close()
finally: srv.terminate()
