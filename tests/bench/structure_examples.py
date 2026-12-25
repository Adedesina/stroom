#!/usr/bin/env python3
"""The two buildings of docs/geometry/examples with columns and beams, made with the tools: every wall, opening, column, beam and lintel goes through the pointer and the keyboard of the Studio. The
script places nothing itself: it only looks where a point is on the screen, and reads what the drawing says of it. They stand on no site and are TESTS, not real buildings.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/structure_examples.py [11-two-storey-house 12-balcony]      OUT=folder writes elsewhere"""
import json, os, socket, subprocess, sys, time
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'tests/studio')); sys.path.insert(0, str(ROOT / 'tests/bench')); sys.dont_write_bytecode = True
os.environ.setdefault('OUT', str(ROOT / 'docs/geometry/examples'))
import run as R, roofs_examples as X
from playwright.sync_api import sync_playwright
OUT = Path(os.environ['OUT']); MADE = {}
make = lambda k, name: lambda f: MADE.__setitem__(k, (name, f)) or f
box = lambda w, h: [[0, 0], [w, 0], [w, h], [0, h]]
def typed(a, name, v): s = a.p.locator('.tac').get_by_role('slider', name=name, exact=True); s.focus(); a.key('Enter'); a.p.keyboard.type(v); a.key('Enter'); a.w(250)
def beam(a, p, q, kind='Beam'): R.frame_(a, kind); a.click(*p); a.click(*q); return a.ids()[0]
def openings(a, kind, L):
    R.away(a, 3); a.tool('opening'); a.tile(kind)
    for q in L: a.click(*q); a.key('Escape') if a.ids() else None; a.w(100); a.tool('opening') if not a.p.is_visible('.tac-opening') else None; a.tile(kind)
    R.away(a, 3)
def lintels(a):      # each opening that says it needs one is picked, and what is offered is tapped
    n = 0
    for o in a.ev('__rg.studio.api.needs().map((n) => [n.at.x, n.at.y])'):
        R.away(a, 2); a.click(*o); s = a.p.locator('.ctx [data-sug]')
        if s.count() and 'lintel' in s.inner_text(): s.click(); a.w(300); n += 1
    R.away(a, 2); return n
def level(a, t): a.p.click('#sLevel'); a.w(300); a.p.locator('.menu-p .mi', has_text=t).first.click(); a.w(600)
def said(a): return a.ev('__rg.A.checks.filter((c) => c.kind !== "code").map((c) => c.msg)')
def finish(a, k, name, times):
    R.away(a, 3); a.p.click('#sJob'); a.w(300); a.p.fill('#mName', f'Test, {name}'); a.p.press('#mName', 'Enter'); a.w(300); R.in3(a); a.w(700); a.p.mouse.move(720, 30)
    for b, i, f in (('#sMore', '#mShot', f'{k}.png'), ('#sJob', '#mSave', f'{k}.stroom.json')):
        a.p.click(b); a.w(300)
        with a.p.expect_download(timeout=40000) as d: a.p.click(i)
        d.value.save_as(OUT / f); a.w(300)
    a.key('1'); a.w(500); R.away(a, 3); level(a, 'Level 1'); a.tool('frame'); a.p.click('#frPlay'); a.w(300); typed(a, 'People and furniture', times); a.w(400); a.p.mouse.move(720, 30); a.w(300); w = R.tray(a); a.p.screenshot(path=str(OUT / f'{k}-play-plan.png'), timeout=60000); R.in3(a); a.w(1200); a.p.mouse.move(720, 30); a.w(300); a.p.screenshot(path=str(OUT / f'{k}-play-3d.png'), timeout=60000); a.p.click('#frPlay'); a.w(300); print(k, name, '| said:', said(a), '| Play:', w, '| page errors', a.errors, flush=True)

@make('11-two-storey-house', 'two-storey house, its beam too shallow')
def _(a):
    at = X.draw(a, box(336, 288)); R.storey(a, "9'"); c = lambda x, y: at((x, y)); a.key('0'); a.w(400)      # 28 by 24 ft over its outside
    for x in (114, 222): R.frame_(a, 'Column'); a.click(*c(x, 144))
    R.frame_(a, 'Beam'); typed(a, 'Depth', '7.25"'); i = beam(a, c(3, 144), c(333, 144))      # over both columns, from wall to wall: three plies of 2x8
    for y0, y1 in ((3, 144), (144, 285)): R.frame_(a, 'Joists'); a.drag(c(60, y0), c(60, y1)); a.p.keyboard.type('16'); a.key('Enter'); a.w(200)
    openings(a, 'Door', [c(168, 285)]); openings(a, 'Window', [c(60, 285), c(276, 285), c(84, 3), c(252, 3)]); n = lintels(a); print('lintels', n)
    a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(800); R.away(a, 2)      # the level on top brings the outside walls along
    for x in (114, 222): R.frame_(a, 'Column'); a.click(*c(x, 144))
    beam(a, c(3, 144), c(333, 144)); R.fpage(a, 'Load'); a.p.locator('.tac-frame').get_by_role('radio', name='Roof', exact=True).click(); a.w(200); openings(a, 'Window', [c(168, 285)]); lintels(a)      # upstairs a window over the front door
    a.tool('roof'); R.sides_words(a, 'Ends', 'Gable'); a.key('Enter'); a.w(500); return '2'

@make('12-balcony', 'balcony on beams that run out past the wall')
def _(a):
    at = X.draw(a, box(240, 192)); R.storey(a, "9'"); c = lambda x, y: at((x, y)); a.key('0'); a.w(400)      # 20 by 16 ft; beams 4 ft apart run 4 ft past its lower wall
    R.frame_(a, 'Beam'); typed(a, 'Depth', '11.25"'); typed(a, 'Plies', '4')
    for x in (24, 72, 120, 168, 216):
        beam(a, c(x, 3), c(x, 189)); a.drag(c(x, 189), c(x, 237)); R.fpage(a, 'Load'); a.p.locator('.tac-frame').get_by_role('radio', name='Balcony', exact=True).click(); a.w(200); typed(a, 'Floor strip' if a.p.locator('.tac').get_by_role('slider', name='Floor strip', exact=True).count() else 'Floor, found', "4'"); a.key('Escape')
    openings(a, 'Door', [c(96, 189)]); openings(a, 'Window', [c(144, 189)]); print('lintels', lintels(a)); a.p.click('#sLevel'); a.w(300); a.p.click('#mAddLevel'); a.w(800); R.away(a, 2)      # the level on top brings the outside walls and their windows along; a door out is put in
    openings(a, 'Door', [c(96, 189)])
    a.tool('wall'); a.tile('Guard (low wall)'); a.p.mouse.move(720, 110)
    for _ in range(20): a.p.mouse.wheel(0, 60) if a.ev('__rg.view.scale') > 11 else None; a.w(60)      # out, until the balcony is clear of the tray
    # a guard round the balcony, over the ends of the beams
    for q in ((18, 189), (18, 237), (222, 237), (222, 189)): a.click(*c(*q))
    assert a.ev("Object.values(__rg.state.walls).filter((w) => w.kind === 'guard').length") == 3, 'the guard has three sides'; R.away(a, 3); a.shot('12-plan'); return '1'

def main():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = subprocess.Popen([sys.executable, str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.2)
    try:
        with sync_playwright() as pw:
            b = R.launch(pw)
            for k in sys.argv[1:] or MADE:
                name, f = MADE[k]; a = R.App(b.new_context(accept_downloads=True), f'http://127.0.0.1:{port}/')
                try: finish(a, k, name, f(a))
                except Exception: a.p.screenshot(path=str(R.SHOTS / f'{k}-stopped.png'), timeout=60000); print('errors', a.errors); raise
            b.close()
    finally: srv.terminate()
if __name__ == '__main__': main()
