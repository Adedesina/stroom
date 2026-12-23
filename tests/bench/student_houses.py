"""LABELLED MADE-UP DESIGNS on two real lots: two student houses near Ohio State University. The edits are written by a script (student_houses.js), not drawn by hand.
Run: SHOTS=folder python tests/bench/student_houses.py blue|cream [quick] [plans] [advice] [whole]
  quick: one 3D picture     plans: each floor with every check     whole: 3D pictures, the saved file, and the file opened again
The lots are read from docs/houses/student-houses/lot-*.json, saved from the county map by sitekit."""
import json, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'studio'))
import run as R
DOCS = R.ROOT / 'docs/houses/student-houses'
def build(a, house, size):
    a.reset(ops=None, size=size); a.p.set_default_timeout(120000)
    a.ev('''async (house) => { const m = await import('/tests/bench/student_houses.js'), S = await import('/src/site.js'), g = __rg, h = m.HOUSES[house]; g.project.name = h.name;
      const data = await (await fetch(`/docs/houses/student-houses/lot-${h.site}.json`)).json(), at = m.stand(data, h);
      S.siteCommit(g.project, { t: 'loadSite', data, label: `Site: ${data.lot.address}` }); S.siteCommit(g.project, { t: 'placeUnit', x: at.x, y: at.y }); g.recompute();
      for (const [i, name] of h.floors.entries()) { if (i) g.lv.addLevel(g.project, [], 'New level'); const id = g.project.activeLevel; g.lv.setLevelHeight(g.project, id, m.H); g.lv.renameLevel(g.project, id, name); g.recompute();
        g.commit({ t: 'setSite', set: { north: at.north }, label: 'Square to the lot' }); g.commit({ t: 'batch', ops: m.floor(house, i), label: 'Laid out the floor (from a script)' }); }
      g.switchLevel(g.project.levelOrder[0]); g.recompute(); return 0 }''', house)
READ = '''() => ({ checks: __rg.A.checks.map(c => [c.kind || c.rule, c.level, c.msg]), rooms: __rg.A.rooms.filter(r => r.area > 4).map(r => [r.name, Math.round(r.area)]), bad: [...__rg.A.doors, ...__rg.A.wins, ...(__rg.A.solids || [])].filter(g => !g.valid).map(g => [g.id, g.why || g.form?.why || '']), gross: Math.round(__rg.A.metrics.gross) })'''
levels = lambda a: a.ev('__rg.project.levelOrder')
DONE = "(async () => { const B = await import('/src/built.js'); return !B.busy() })()"
def look(a, style='ink', ink=0x111211): a.ev("async (k) => { const st = await import('/src/style.js'); __rg.v3d.setStyle({ ...st.defaultStyle(), style: k[0], ink: k[1], detail: 'editorial' }); return 0 }", [style, ink])
def in3d(a, level, whole):
    a.ev('i => (__rg.switchLevel(i), 0)', level)
    if not a.ev('__rg.ui.in3d'): a.key('3'); a.w(1500)
    if a.ev('!!__rg.ui.whole') != whole: a.ev("__rg.api.see3('whole')")
    a.p.wait_for_function(DONE, polling=300); a.w(1200)
def quick(a, house):
    build(a, house, (1400, 1400)); in3d(a, levels(a)[-1], True); a.shot(f'{house}-quick'); return True, 'one picture'
def plans(a, house):
    build(a, house, (1440, 900)); a.key('\\'); a.w(400); bad = 0
    for n, i in enumerate(levels(a)):
        a.ev('i => (__rg.switchLevel(i), 0)', i); a.w(700); a.key('0'); a.w(900); a.key('0'); a.w(1500); a.shot(f'{house}-plan-{n + 1}' if n else f'{house}-lot')
        if not n:      # the ground floor frames the whole lot: a second picture of the house alone
            a.ev('''() => { const W = Object.values(__rg.state.walls), X = W.flatMap(w => [w.x1, w.x2]), Y = W.flatMap(w => [w.y1, w.y2]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), v = __rg.view; v.scale = 780 / (y1 - y0 + 4); v.ox = 720 - (x0 + x1) / 2 * v.scale; v.oy = 450 - (y0 + y1) / 2 * v.scale; __rg.recompute(); return 0 }'''); a.w(1200); a.shot(f'{house}-plan-1')
        q = a.ev(READ); bad += len(q['bad']); print(n + 1, json.dumps(q, ensure_ascii=False), flush=True)
    return not bad, f'{bad} openings or solids that do not fit'
def turn(a, quarters):      # drag the 3D view round by quarter turns; it settles on the nearest corner
    w, h = a.p.viewport_size['width'], a.p.viewport_size['height']
    for _ in range(quarters): a.p.mouse.move(w * .3, h * .1); a.p.mouse.down(); a.p.mouse.move(w * .3 + h / 4, h * .1, steps=12); a.p.mouse.up(); a.w(1500)
def alone(a):      # for a picture only: the neighbours left out, so that they do not hide the house. The drawing keeps them
    a.ev("() => { __rg.ui.siteGeo = { ...__rg.ui.siteGeo, buildings: [] }; return 0 }")
def whole(a, house):
    build(a, house, (1200, 1200)); f = str(DOCS / f'{house}.stroom.json'); a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    d.value.save_as(f); a.key('Escape'); a.w(300); L = levels(a)
    in3d(a, L[-1], True); look(a); a.key('\\'); a.w(1500); a.shot(f'{house}-street')
    alone(a); in3d(a, L[0], False); a.ev("__rg.api.see3('cut')"); a.p.mouse.move(600, 600); a.p.mouse.wheel(0, -260); a.w(900)
    for n, i in enumerate(L): in3d(a, i, False); look(a); a.w(1500); a.shot(f'{house}-open-{n + 1}')
    a.ev("__rg.api.see3('cut')")
    in3d(a, L[-1], True); look(a); a.w(1500); eyes = []
    for q in range(4): a.shot(f'{house}-3d-{q + 1}'); eyes.append(round(a.ev('__rg.v3d.eye().az'))); turn(a, 1)
    q = '() => __rg.stack.levels.map(l => { const L = l.A || __rg.A; return [l.name, L.geo.walls.size, L.furn.length, L.rooms.length, Math.round(L.rooms.reduce((n, r) => n + r.area, 0))] })'
    was = a.ev(q); a.reset(ops=None); a.p.set_input_files('#file', f); a.w(5000); now = a.ev(q); name = a.ev('__rg.project.name'); print(json.dumps(was), name, 'eye', eyes)
    return now == was and len(was) == 3 and 'made up' in name, f'opens again the same: {now == was}'
def advice(a, house):      # the opt-in building-code and clearance advice, floor by floor: read and reported, not a claim that anything meets a code
    build(a, house, (1440, 900)); a.ev('(__rg.ui.lens.code = true, __rg.recompute(), 0)')
    for n, i in enumerate(levels(a)): a.ev('i => (__rg.switchLevel(i), __rg.recompute(), 0)', i); a.w(600); print(n + 1, json.dumps(a.ev(READ)['checks'], ensure_ascii=False), flush=True)
    return True, 'read'
def main():
    house, want = sys.argv[1], sys.argv[2:] or ['plans', 'whole']; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); ok = True
    srv = subprocess.Popen(['python3', str(R.ROOT / 'tools/serve.py'), str(port)], cwd=R.ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.3)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader']); a = R.App(b.new_context(accept_downloads=True, device_scale_factor=float(os.environ.get('SCALE', 1))), url)
            for w in want:
                a.errors.clear(); good, d = globals()[w](a, house); ok = ok and good and not a.errors; print('PASS' if good and not a.errors else 'FAIL', house, w, d, a.errors[:3], flush=True)
            b.close()
    finally: srv.terminate()
    sys.exit(0 if ok else 1)
if __name__ == '__main__': main()
