"""IFC4 export test on an isolated copy of one hotel room (Sediment, Level 3, Bedroom 1). Two steps, two programs:

  ~/.venvs/stroom-e2e/bin/python tests/ifc/run.py         # 1. makes the copy, edits it in the real editor, writes the IFC files
  ~/.venvs/stroom-ifc/bin/python tests/ifc/verify.py      # 2. reads them back with IfcOpenShell, without any Stroom code

The Sediment file is only read. Everything written goes to tests/ifc/out/ (not in git). Setup: tests/ifc/README.md."""
import functools, hashlib, http.server, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]; OUT = Path(__file__).parent / 'out'; OUT.mkdir(exist_ok=True)
SRC = ROOT / 'docs/deficiencies/sediment-tower/sediment-tower-corrected.json'; ORIG = SRC.with_name('sediment-tower.json')
LEVEL = 'level-yl7fcz'; UID = 'sediment-l3-bedroom-1-test-copy'; NAME = 'TEST COPY: Sediment L3 Bedroom 1'
WINDOW = 'nTESTwin'; NOTES = {WINDOW: 'TEST window, not in Sediment: added to this copy only, to test a hosted window',
                              'wgaktb8': 'Cut at the suite edge for this test', 'w267479': 'Cut at the suite edge for this test', 'wnxkx4b': 'End trimmed 1.9 in to meet the facade for this test', 'w0hqbzx': 'Cut at the suite edge for this test'}
KEEP = ['wgaktb8', 'wmn7kij', 'w267479', 'wqfu3gl', 'w65jkjp', 'w0hqbzx', 'wnxkx4b', 'wr1pex8', 'wqlpfku', 'wokimtm', 'wzpzjgx']; DOOR = 'du1f237'
sha = lambda p: hashlib.sha1(p.read_bytes()).hexdigest()


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.wasm': 'application/wasm'}
    def log_message(self, *a): pass
    def do_GET(self):      # the icon is part of the published site, not of the planner's folder
        if self.path == '/favicon.svg': self.send_response(204); self.end_headers()
        else: super().do_GET()


def suite(s, comps):
    """the copy: only this room's walls and door, three long walls cut at its edge, and one labelled test window"""
    w = {k: dict(s['walls'][k]) for k in KEEP}; door = dict(s['doors'][DOOR]); east, south = w['w0hqbzx'], w['wnxkx4b']
    w['wgaktb8']['x1'] = east['x1']                          # facade: from the corridor wall to the curved corner
    south['x1'] = w['w267479']['x1']                         # the wall of the next room: to the facade's centreline, so the corner closes (it lost 1.9 in inside the glass wall)
    w['w267479']['y2'] = south['y1']                         # facade: from the curved corner to the wall of the next room
    cut = east['y1'] - south['y1']; east['y1'] = south['y1']; door['s'] -= cut      # the corridor wall starts cut nearer: the door stays where it is
    ops = [{'t': 'addWall', **x} for x in w.values()] + [{'t': 'addDoor', **door}, {'t': 'addWin', 'id': WINDOW, 'wall': 'wnxkx4b', 's': 14, 'width': 8, 'sill': 30, 'head': 84}]
    empty = lambda: {'main': {'id': 'main', 'name': 'main', 'parent': None, 'forkAt': 0, 'ops': [], 'created': 0}}
    own = empty(); own['main']['ops'] = [{'t': 'batch', 'label': 'TEST COPY of Sediment L3 Bedroom 1', 'ops': ops}]
    shell = comps['shell']; p = {'v': 1, 'uid': UID, 'shell': shell, 'current': 'main', 'head': 0, 'branches': empty(), 'compartments': {}, 'levelOrder': comps['levelOrder'][:3], 'activeLevel': LEVEL}
    for i in comps['levelOrder'][:3]:      # the two floors below stay as empty storeys, so Level 3 keeps its height above ground
        c = comps['compartments'][i]; p['compartments'][i] = {k: c[k] for k in ('id', 'kind', 'name', 'levelName', 'height', 'slab', 'access', 'store') if k in c}
        if i != 'unit-1': p['compartments'][i].update(v=1, shell=shell, current='main', head=1 if i == LEVEL else 0, branches=own if i == LEVEL else empty())
    p['compartments'][LEVEL]['levelName'] = 'Level 3'
    return {'project': p}


EXPORT = '''async ([notes, name, sy]) => { const { exportIFC } = await import('/tests/ifc/export.mjs'), L = __rg.stack.levels[__rg.stack.cur], p = __rg.project;
  const r = await exportIFC({ state: __rg.state, level: L, slabRings: __rg.stack.slabs[__rg.stack.cur], uid: p.uid, name, notes, sy }); return { text: r.text, made: r.made }; }'''


def main():
    before = sha(SRC), sha(ORIG); comps = json.loads(SRC.read_text())['project']
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); url = f'http://127.0.0.1:{srv.server_port}/'; err = []

        def page(file, n):
            p = b.new_context(viewport={'width': 1500, 'height': 950}, accept_downloads=True).new_page(); p.on('pageerror', lambda e: err.append(str(e))); p.on('console', lambda m: err.append(m.text) if m.type == 'error' and 'ERR_' not in m.text else None)
            p.goto(url); p.wait_for_function('window.__rg && window.__rg.A'); p.set_input_files('#file', str(file)); p.wait_for_function(f"__rg.project.levelOrder.length === {n} && __rg.project.activeLevel"); p.wait_for_timeout(500)
            if p.evaluate('__rg.project.activeLevel') != LEVEL: p.click(f'[data-level="{LEVEL}"]'); p.wait_for_timeout(500)
            return p

        def save(p, n):      # the editor's own Export button, then the IFC of the same plan
            with p.expect_download() as d: p.click('#bExport')
            d.value.save_as(OUT / f'{n}.json'); r = p.evaluate(EXPORT, [NOTES, NAME, -1]); (OUT / f'{n}.ifc').write_text(r['text']); return r

        def commit(p, *ops, label): p.evaluate('([ops, label]) => __rg.commit({ t: "batch", ops, label })', [list(ops), label]); p.wait_for_timeout(300)

        big = page(SRC, 13); st = big.evaluate('JSON.parse(JSON.stringify(__rg.state))'); big.close()
        (OUT / 'suite-start.json').write_text(json.dumps(suite(st, comps)))
        p = page(OUT / 'suite-start.json', 3); save(p, 'a'); p.evaluate('__rg.ui.selSet.clear()'); p.click('#bFit') if p.query_selector('#bFit') else None; p.screenshot(path=str(OUT / 'plan.png'))
        (OUT / 'a-again.ifc').write_text(p.evaluate(EXPORT, [NOTES, NAME, -1])['text'])
        (OUT / 'fault-mirrored.ifc').write_text(p.evaluate(EXPORT, [NOTES, NAME, 1])['text'])
        q = page(OUT / 'a.json', 3); save(q, 'b-reopened'); q.close()
        # edits a person would make: slide the bathroom wall, widen and move the door, move the window, push the facade out 1 ft
        commit(p, {'t': 'moveWall', 'id': 'wqfu3gl', 'to': 90, 'arcs': 1}, {'t': 'setDoor', 'id': DOOR, 'set': {'width': 7}}, {'t': 'setWin', 'id': WINDOW, 'set': {'s': 18, 'sill': 36}}, label='Moved a wall, the door and the window'); save(p, 'c-edited')
        commit(p, {'t': 'moveWall', 'id': 'w267479', 'to': 50.821522, 'arcs': 1}, label='Moved the curved facade out 12 in'); save(p, 'd-facade'); p.screenshot(path=str(OUT / 'plan-edited.png'))
        for _ in range(2): p.keyboard.press('Meta+z'); p.wait_for_timeout(200)
        save(p, 'e-undone')
        # add a partition, then take it away: a new element gets a new id and the others keep theirs
        commit(p, {'t': 'addWall', 'id': 'wTESTnew', 'x1': 70, 'y1': 100, 'x2': 70, 'y2': 112, 'thick': 4.5}, label='Added a partition'); save(p, 'f-added')
        commit(p, {'t': 'editWall', 'id': 'w267479', 'set': {'glass': {'div': 30}}}, label='Mullions every 30 in'); save(p, 'g-mullions')
        b.close()
    srv.shutdown(); after = sha(SRC), sha(ORIG)
    print('originals unchanged:', before == after, after); print('page errors:', err or 'none'); print('wrote', ', '.join(sorted(x.name for x in OUT.iterdir())))
    assert before == after and not err


if __name__ == '__main__': main()
