#!/usr/bin/env python3
"""The pictures from inside of a stair example: its file opened in the app, 3D, "Stand inside", a few steps back with the wheel, the lens typed, the head turned with a drag, "Save a picture" (CLAUDE.md, HARD RULE: the script only does what a hand can do).
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/stairs_inside.py [01-benchmark]      OUT=folder writes elsewhere"""
import json, sys, time
import stairs_benchmark as B
from stairs_benchmark import OUT, Bench, sync_playwright
NAME = next((a for a in sys.argv[1:] if not a.startswith('-')), '01-benchmark'); SRC = OUT / f'{NAME}.stroom.json'
if not SRC.exists(): SRC = B.ROOT / f'docs/geometry/examples/stairs/{NAME}.stroom.json'
POSE = {'back': 9, 'lens': 66, 'turn': (-35, -22), 'size': (960, 1240)}      # where one stands and looks: about the place the photo was taken from

def inside(h):
    p = h.p; W, H = 960, 560; p.set_viewport_size({'width': W, 'height': H}); p.set_input_files('#file', str(SRC)); h.w(1500); h.level(1); h.hit('3'); h.w(1200); p.click('.tac [data-k=inside]'); h.w(900); p.click('.tac [data-k=reads]'); h.w(300)
    x, y = W / 2, H * .3; p.mouse.move(x, y); [(p.mouse.wheel(0, 160), h.w(20)) for _ in range(POSE['back'])]; k = p.locator('.kn[aria-label="Lens"]').first; k.focus(); p.keyboard.type(str(POSE['lens'])); p.keyboard.press('Enter'); h.w(300)
    p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + POSE['turn'][0], y + POSE['turn'][1], steps=4); p.mouse.up(); h.w(150); p.set_viewport_size({'width': POSE['size'][0], 'height': POSE['size'][1]}); h.w(1500); p.screenshot(path=OUT / f'{NAME}-inside-app.png')
    with p.expect_download(timeout=120000) as d: p.evaluate("(document.querySelector('#sShot').click(), 0)")
    d.value.save_as(OUT / f'{NAME}-inside.png'); return h.ev('__rg.v3d.eyes()')

def main():
    s = B.socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = B.subprocess.Popen(['python3', str(B.ROOT / 'tools/serve.py'), str(port)], cwd=B.ROOT, stdout=B.subprocess.DEVNULL, stderr=B.subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; t = time.time(); OUT.mkdir(parents=True, exist_ok=True)
    for _ in range(80):
        try: B.urllib.request.urlopen(url, timeout=1); break
        except OSError: time.sleep(.1)
    try:
        with sync_playwright() as pw: b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); h = Bench(b.new_context(viewport={'width': 960, 'height': 560}, device_scale_factor=2, accept_downloads=True), url); h.start(); h.p.set_default_timeout(120000); r = inside(h); e = h.errors; b.close()
    finally: srv.terminate()
    print(json.dumps({'eyes': r, 'errors': e, 'seconds': round(time.time() - t)})); return bool(e)
if __name__ == '__main__': sys.exit(main())
