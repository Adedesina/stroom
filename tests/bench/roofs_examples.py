#!/usr/bin/env python3
"""The houses of docs/geometry/examples/roofs, made with the tools: walls, levels, roofs and names go through the pointer and the keyboard of the Studio. The script places nothing itself: it only looks
where a point is on the screen (docs/geometry/SHAPES.md, "No faking"). They are TESTS of the roof tools after real houses (tests/studio/houses.json has the sources and says which size is printed,
scaled or estimated); they stand on no site and are no survey.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/roofs_examples.py [H1 H3 ...]      OUT=folder writes elsewhere"""
import os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'tests/studio')); sys.dont_write_bytecode = True
import run as R
from playwright.sync_api import sync_playwright
OUT = Path(os.environ.get('OUT', ROOT / 'docs/geometry/examples/roofs')); OUT.mkdir(parents=True, exist_ok=True); MADE = {}
house = lambda k, name: lambda f: MADE.__setitem__(k, (name, f)) or f
ft = lambda i: f"{int(i // 12)}'" + (f'{i % 12:g}"' if i % 12 else '')

def draw(a, O):      # the walls along their outside, as the source gives them: a click, then the way and the length typed, corner after corner. Returns where a place of the outline (inches) is in cells
    a.reset([]); a.key('w'); a.w(300); a.p.click('#sNoSite'); a.w(200); a.p.locator('.tac').get_by_role('radiogroup', name='Your line is', exact=True).locator('[data-k=out]').click()
    w, h = (max(p[i] for p in O) / 6 for i in (0, 1)); a.p.mouse.move(720, 300)
    for _ in range(40):
        s = a.ev('__rg.view.scale')
        if s * w < 900 and s * (h + 20) < 520: break
        a.p.mouse.wheel(0, 60); a.w(60)
    a.w(300); s = a.ev('__rg.view.scale'); x, y = 720 - w * s / 2 + O[0][0] / 6 * s, 60 + O[0][1] / 6 * s; a.p.mouse.move(x, y, steps=4); a.w(80); a.p.mouse.click(x, y); a.w(200); q = a.ev('() => [__rg.studio.api.ui.chain[0], __rg.studio.api.ui.chain[1]]'); at = lambda p: (q[0] + (p[0] - O[0][0]) / 6, q[1] + (p[1] - O[0][1]) / 6)
    for i in range(len(O) - 1):
        p, r = at(O[i]), at(O[i + 1]); a.p.mouse.move(*a.at(p[0] + (r[0] - p[0]) * .6, p[1] + (r[1] - p[1]) * .6), steps=4); a.w(100); a.p.keyboard.type(ft(abs(O[i + 1][0] - O[i][0]) + abs(O[i + 1][1] - O[i][1]))); a.key('Enter'); a.w(200)
    a.click(*at(O[0])); a.w(300); [a.key('Escape') for _ in range(2)]; a.key('0'); a.w(500); return at
def mids(O, at): return [at([(O[i][k] + O[(i + 1) % len(O)][k]) / 2 for k in (0, 1)]) for i in range(len(O))]
def finish(a, k, name):
    [a.key('Escape') for _ in range(3)]; a.p.click('#sJob'); a.w(300); a.p.fill('#mName', f'Test, {name}'); a.p.press('#mName', 'Enter'); a.w(300); R.in3(a); a.w(500)
    for b, i, f in (('#sMore', '#mShot', f'{k}.png'), ('#sJob', '#mSave', f'{k}.stroom.json')):
        a.p.click(b); a.w(300)
        with a.p.expect_download(timeout=30000) as d: a.p.click(i)
        d.value.save_as(OUT / f); a.w(300)
    q = R.met(a); L = a.ev(R.LEAKS); print(k, name, '| roofs', a.n('shapes'), '| wrong', q['bad'], '| lines out', L['out'], 'of', L['rays'], '| page errors', a.errors, flush=True); a.key('1'); a.w(400); a.shot(f'{k}-plan')
def roof(a, H, ends='Gable'): a.tool('roof'); R.sides_words(a, 'Ends', ends); R.kn(a, 'Pitch', H.get('pitch') or H['upper']); R.kn(a, 'Eaves', H.get('eaves', 12)); a.key('Enter'); a.w(400)

@house('H1', 'Ohler farmhouse, Mill Run, Pennsylvania')
def _(a, H):
    draw(a, H['outline']); R.storey(a, "9'"); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(700); a.key('Escape'); a.w(200); roof(a, H)      # the level on top brings the outside walls along
@house('H3', 'Garden Valley bungalow, Idaho')
def _(a, H):
    O = H['outline']; at = draw(a, O); R.storey(a, "10'"); roof(a, H); [a.key('Escape') for _ in range(2)]
    if not a.p.is_visible('.tac-roof'): a.key('j'); a.w(300)
    x0, x1, y = 294 / 2 - H['porch']['wide'] / 2, 294 / 2 + H['porch']['wide'] / 2, max(p[1] for p in O); R.pickt(a, 'rect'); a.click(*at((x0, y))); a.p.mouse.move(*a.at(*at((x0 + 60, y + 40))), steps=4); a.w(120); a.p.keyboard.type(f'{H["porch"]["wide"]}" x {H["porch"]["deep"]}"'); a.key('Enter'); a.w(400); R.kn(a, 'Above floor', H['porchPlate']); R.kn(a, 'Pitch', H['pitch']); R.sides_words(a, 'Ends', 'Front')
@house('H9', 'Gordon-Van Tine Home No. 710')
def _(a, H): draw(a, H['outline']); R.storey(a, "10'"); roof(a, H)
@house('H15', 'Gordon-Van Tine Home No. 704')
def _(a, H):
    O = H['outline']; at = draw(a, O); R.storey(a, "10'"); roof(a, H); M = mids(O, at)
    for i in (0, 2): R.side(a, M[i], pitch=H['lower'], turn=H['changesAt'], above=H['upper'])
@house('H22', 'USDA farmhouse, Plan 7076')
def _(a, H): O = H['outline']; at = draw(a, O); R.storey(a, "10'"); roof(a, H, 'Slope'); R.side(a, mids(O, at)[4], turn=H['gableFrom'], above='up')
@house('H24', 'USDA farmhouse, Plan 7046')
def _(a, H): draw(a, H['outline']); R.storey(a, "10'"); roof(a, H)

def main():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = subprocess.Popen([sys.executable, str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.2)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal'])
            for k in sys.argv[1:] or MADE: name, f = MADE[k]; a = R.App(b.new_context(accept_downloads=True), f'http://127.0.0.1:{port}/'); f(a, R.HOUSES[k]); finish(a, k, name); a.ctx.close()
            b.close()
    finally: srv.terminate()
if __name__ == '__main__': main()
