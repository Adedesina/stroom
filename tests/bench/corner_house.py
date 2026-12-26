"""LABELLED DESIGN, not a real site: a five-storey house made from a hand sketch. The edits are written by a script (corner_house.js), not drawn by hand.
Run: SHOTS=folder ~/.venvs/stroom-e2e/bin/python tests/bench/corner_house.py [plans|whole]      plans: each floor with every check; whole: 3D pictures and the saved file"""
import json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'studio'))
import run as R
R.TESTS.clear()
def build(a, size=(1440, 900)):
    a.reset(ops=None, size=size); a.p.set_default_timeout(90000)
    a.ev('''async () => { const m = await import('/tests/bench/corner_house.js'), g = __rg; g.project.name = 'Corner house (made up)';
      for (const [i, l] of m.LEVELS.entries()) { if (i) g.lv.addLevel(g.project, [], 'New level'); const id = g.project.activeLevel; g.lv.setLevelHeight(g.project, id, l.height); g.lv.renameLevel(g.project, id, l.name); g.recompute();
        g.commit({ t: 'batch', ops: m.floor(i), label: 'Laid out the floor (from a script)' }); }
      const o = g.project.levelOrder; g.switchLevel(o[0]); g.commit({ t: 'setStair', id: 'lift', set: { to: o[4] }, label: 'The lift stops at the gym' }); g.recompute(); return 0 }''')
READ = '''() => ({ checks: __rg.A.checks.map(c => [c.kind || c.rule, c.level, c.msg]), rooms: __rg.A.rooms.filter(r => r.area > 4).map(r => [r.name, Math.round(r.area)]), bad: [...__rg.A.doors, ...__rg.A.wins, ...(__rg.A.solids || [])].filter(g => !g.valid).map(g => [g.id, g.why || g.form?.why || '']), gross: Math.round(__rg.A.metrics.gross) })'''
def levels(a): return a.ev('__rg.project.levelOrder')
@R.test('plans', 'Each floor, with every check')
def _(a):
    build(a); a.key('\\'); a.w(400); bad = 0
    for n, i in enumerate(levels(a)):
        a.ev('i => (__rg.switchLevel(i), 0)', i); a.w(700); a.key('0'); a.w(900); a.key('0'); a.w(1500); a.shot(f'plan-{n + 1}'); q = a.ev(READ); bad += len(q['bad']); print(n + 1, json.dumps(q, ensure_ascii=False, indent=0), flush=True)
    return not bad, f'{bad} openings or solids that do not fit'
LOOK = """async (k) => { const st = await import('/src/style.js'); __rg.v3d.setStyle({ ...st.defaultStyle(), style: k[0], ink: k[1], detail: k[2] }); return 0 }"""
DONE = "(async () => { const B = await import('/src/built.js'); return !B.busy() })()"
@R.test('whole', 'The house in 3D, floor by floor and whole, saved and opened again')
def _(a):
    build(a, (1400, 1400)); names = ['arrive', 'gather', 'children', 'king-queen', 'gym-terrace', 'house']
    a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    f = str(R.SHOTS / 'corner-house.stroom.json'); d.value.save_as(f); a.key('Escape'); a.w(300)
    # each floor opened from above, on the floors below it; the roof is the whole house
    a.key('3')
    for n, i in zip(names, levels(a)):
        a.ev('i => (__rg.switchLevel(i), 0)', i); a.p.wait_for_function(DONE, polling=300); a.w(900)
        if n == 'house': a.shot('3d-app')
        a.key('\\'); a.ev(LOOK, ['engraved', 0x1d4452, 'editorial']); a.w(1600); a.shot(f'3d-{n}'); a.key('\\'); a.w(400)
    q = '() => __rg.stack.levels.map(l => { const L = l.A || __rg.A; return [l.name, L.geo.walls.size, L.furn.length, L.rooms.length, Math.round(L.rooms.reduce((n, r) => n + r.area, 0))] })'
    was = a.ev(q); a.reset(ops=None); a.p.set_input_files('#file', f); a.w(4000); now = a.ev(q); name = a.p.inner_text('#sJob'); print(json.dumps(was), name)
    return now == was and len(was) == 6 and 'made up' in name, f'opens again the same: {now == was}; called {name}'
if __name__ == '__main__': R.main()
