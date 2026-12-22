"""LABELLED TEST, not a real site: the wavy benchmark tower (tower_wavy.py) turned into an apartment building. The edits are written by a script, not drawn by hand.
Run: SHOTS=folder ~/.venvs/stroom-e2e/bin/python tests/bench/tower_apartments.py [plans|look]      plans: ground, a floor of two homes, a floor of one, with every check"""
import json, os, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'studio'))
import run as R
R.TESTS.clear()
KIND = lambda i: 'ground' if i == 0 else 'two' if i < 11 else 'one'
def build(a, floors):
    a.reset(ops=None); a.p.set_default_timeout(60000)
    a.ev('''async (F) => { const m = await import('/tests/bench/tower_apartments.js'), g = __rg; let k = 0;
      for (const [i, kind] of F) { if (k++) g.lv.addLevel(g.project, [], 'New level'); g.recompute(); const id = g.project.activeLevel; g.lv.setLevelHeight(g.project, id, i ? 120 : 144); g.lv.renameLevel(g.project, id, i ? `Level ${i + 1}` : 'Ground'); g.recompute();
        g.commit({ t: 'batch', ops: m.floor(i, kind), label: 'Laid out the floor (labelled test)' }); } g.recompute(); return 0 }''', floors)
READ = '''() => ({ checks: __rg.A.checks.map(c => c.msg), rooms: __rg.A.rooms.filter(r => r.area > 4).map(r => [r.name, Math.round(r.area)]), bad: [...__rg.A.doors, ...__rg.A.wins].filter(g => !g.valid).map(g => g.id) })'''
@R.test('plans', 'One floor of each kind')
def _(a):
    build(a, [[0, 'ground'], [1, 'two'], [11, 'one']]); a.key('\\'); a.w(400); ids = a.ev('__rg.project.levelOrder')
    for n, i in zip(('ground', 'two', 'one'), ids):
        a.ev('i => (__rg.switchLevel(i), 0)', i); a.w(900); a.key('0'); a.w(900); a.key('0'); a.w(2600); a.shot('plan-' + n); print(n, json.dumps(a.ev(READ), ensure_ascii=False), flush=True)
    return True, ''
@R.test('whole', 'All 14 floors: checked, timed, photographed and saved')
def _(a):
    build(a, [[i, KIND(i)] for i in range(14)]); a.ev("(__rg.project.name = 'Wavy tower apartments (test)', 0)"); left = {}
    for i, l in enumerate(a.ev('__rg.project.levelOrder')):
        a.ev('i => (__rg.switchLevel(i), 0)', l); q = a.ev(READ); left[i + 1] = [c for c in q['checks'] if 'cantilever' not in c] + [f'does not fit: {b}' for b in q['bad']]
    homes = 10 * 2 + 3; print('checks left:', json.dumps(left, ensure_ascii=False)); print('homes', homes, 'rooms on the top floor', a.ev(READ)['rooms'])
    a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    d.value.save_as(str(R.SHOTS / 'tower-apartments.stroom.json')); a.key('Escape'); a.w(300)
    # how long until the building is there to look at, the longest time the page did not answer, and when every floor is joined
    a.ev("(window.__gap = 0, window.__on = performance.now(), (function tick(t) { window.__gap = Math.max(window.__gap, performance.now() - window.__on); window.__on = performance.now(); setTimeout(tick, 0); })(), 0)")
    t = time.time(); a.key('3'); a.ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(0))))'); print('3D to look at after', round(time.time() - t, 1), 's'); a.w(1200)
    a.ev('window.__first = window.__gap, window.__gap = 0, 0'); a.p.wait_for_function("(async () => { const B = await import('/src/built.js'); return !B.busy() })()", timeout=60000, polling=200)
    print('every floor joined after', round(time.time() - t, 1), 's; longest freeze ms: opening', round(a.ev('window.__first')), 'after', round(a.ev('window.__gap')))
    print('worst level to join, ms:', a.ev('''async () => { const B = await import('/src/built.js'); return Math.round(Math.max(...__rg.stack.levels.map(l => B.builtLevel((l.A || __rg.A).geo, 107)?.ms || 0))) }'''))
    a.w(900); a.key('\\'); a.w(3200); a.shot('3d'); a.key('\\')
    # the saved file, opened in an empty Studio, is the same building
    q = '() => __rg.stack.levels.map(l => { const L = l.A || __rg.A; return [l.name, L.geo.walls.size, L.furn.length, L.rooms.length, Math.round(L.rooms.reduce((n, r) => n + r.area, 0))] })'
    was = a.ev(q); a.reset(ops=None); a.p.set_input_files('#file', str(R.SHOTS / 'tower-apartments.stroom.json')); a.w(4000); same = a.ev(q) == was and len(was) == 14; print('opens again the same:', same)
    return same and not any(left[i] for i in left if [c for c in left[i] if 'sun in' not in c]), ''
if __name__ == '__main__': R.main()
