"""Export IFC, tested the way a person uses it: real clicks, drags and keys in Chrome, and the files the browser really saves.

  ~/.venvs/stroom-e2e/bin/python tests/ifc/run.py         # 1. works in the editor and saves the files
  ~/.venvs/stroom-ifc/bin/python tests/ifc/verify.py      # 2. reads them back with IfcOpenShell, without any Stroom code

Two drawings: a copy of one hotel room (Sediment, Level 3, Bedroom 1) and a small studio drawn from nothing here (test data, not a real
building). Then every level of a copy of the whole hotel, to see where the limits are. The Sediment file is only read.
Everything goes to tests/ifc/out/ (not in git)."""
import hashlib, importlib.util, json, shutil, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]; OUT = Path(__file__).parent / 'out'; SHOTS = ROOT / 'docs/ifc'
SRC = ROOT / 'docs/deficiencies/sediment-tower/sediment-tower-corrected.json'; ORIG = SRC.with_name('sediment-tower.json'); LEVEL = 'level-yl7fcz'
KEEP = ['wgaktb8', 'wmn7kij', 'w267479', 'wqfu3gl', 'w65jkjp', 'w0hqbzx', 'wnxkx4b', 'wr1pex8', 'wqlpfku', 'wokimtm', 'wzpzjgx']; DOOR = 'du1f237'
sha = lambda p: hashlib.sha1(p.read_bytes()).hexdigest()
spec = importlib.util.spec_from_file_location('e2e', ROOT / 'tests/e2e/run.py'); e2e = importlib.util.module_from_spec(spec); sys.modules['e2e'] = e2e; spec.loader.exec_module(e2e)
DOC = 'JSON.stringify(__rg.project)'


def suite(s, proj):
    """the copy: only this room's walls and its door, with the long walls cut at its edge. Nothing is added to it"""
    w = {k: dict(s['walls'][k]) for k in KEEP}; door = dict(s['doors'][DOOR]); east, south = w['w0hqbzx'], w['wnxkx4b']
    w['wgaktb8']['x1'] = east['x1']; south['x1'] = w['w267479']['x1']; w['w267479']['y2'] = south['y1']
    cut = east['y1'] - south['y1']; east['y1'] = south['y1']; door['s'] -= cut      # the corridor wall starts cut nearer: the door stays where it is
    ops = [{'t': 'addWall', **x} for x in w.values()] + [{'t': 'addDoor', **door}]; began = proj['branches']['main']['created']
    empty = lambda: {'main': {'id': 'main', 'name': 'main', 'parent': None, 'forkAt': 0, 'ops': [], 'created': began}}
    own = empty(); own['main']['ops'] = [{'t': 'batch', 'label': 'TEST COPY of Sediment L3 Bedroom 1', 'ops': ops}]
    shell = proj['shell']; p = {'v': 1, 'shell': shell, 'current': 'main', 'head': 0, 'branches': empty(), 'compartments': {}, 'levelOrder': proj['levelOrder'][:3], 'activeLevel': LEVEL}
    for i in proj['levelOrder'][:3]:      # the two floors below stay as empty storeys, so Level 3 keeps its height above ground
        c = proj['compartments'][i]; p['compartments'][i] = {k: c[k] for k in ('id', 'kind', 'name', 'levelName', 'height', 'slab', 'access', 'store') if k in c}
        if i != 'unit-1': p['compartments'][i].update(v=1, shell=shell, current='main', head=1 if i == LEVEL else 0, branches=own if i == LEVEL else empty())
    return {'project': p}


class Person(e2e.App):
    """one browser window of its own, with nothing in it"""
    def __init__(self, browser, url, log):
        self.ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); super().__init__(self.ctx.new_page(), url); self.log = log
        self.p.goto(url); self.p.wait_for_function('window.__rg && window.__rg.A', timeout=20000)

    off = (0, 0)      # an empty drawing opens with 0, 0 in the middle of the screen
    def scr(self, x, y): return super().scr(x + self.off[0], y + self.off[1])

    def open(self, f): self.p.set_input_files('#file', str(f)); self.p.wait_for_function("document.querySelector('#toast')?.textContent === 'Project opened'", timeout=60000); self.p.wait_for_timeout(700); self.p.click('#bFit'); self.p.wait_for_timeout(200)

    def json(self, name):
        with self.p.expect_download() as d: self.p.click('#bExport')
        d.value.save_as(OUT / f'{name}.json')

    def ifc(self, name, shot=None, whole=None):
        """press Export IFC, read the window, press Save. Clicks and time are counted from the first press to the file on disk"""
        clicks, t0 = 2, time.time(); self.p.click('#bIfc'); self.p.wait_for_selector('#ifcDlg'); t1 = time.time()
        if whole is not None and self.p.get_attribute(f'[data-part="{"" if whole else 1}"]', 'aria-checked') != 'true': self.p.click(f'[data-part="{"" if whole else 1}"]'); clicks += 1
        rows = {c: [x.strip() for x in self.p.eval_on_selector_all(f'.ifc-lists .{c} li', 'q => q.map(x => x.querySelector("b")?.textContent + (x.querySelector("span") ? ": " + x.querySelector("span").textContent : ""))')] for c in ('go', 'mid', 'no')}
        if shot: self.p.wait_for_timeout(250); self.p.screenshot(path=str(SHOTS / f'{shot}.png'))
        if self.p.is_disabled('#ifcGo'): why = self.p.inner_text('.ifc-stop'); self.p.keyboard.press('Escape'); self.log[name] = {'stopped': why, 'preview': rows}; return None
        t2 = time.time()
        try:
            with self.p.expect_download(timeout=60000) as d: self.p.click('#ifcGo')
            d.value.save_as(OUT / f'{name}.ifc')
        except Exception:
            why = self.p.inner_text('#ifcNote'); self.p.keyboard.press('Escape'); self.log[name] = {'failed': why, 'preview': rows}; print('  FAILED', name, why); return None
        self.log[name] = {'file': d.value.suggested_filename, 'clicks': clicks, 'window_s': round(t1 - t0, 2), 'save_s': round(time.time() - t2, 2), 'kb': round((OUT / f'{name}.ifc').stat().st_size / 1024), 'preview': rows, 'selected': self.sel()}
        print(f'  {name}: {clicks} clicks, window {t1 - t0:.2f} s, file {self.log[name]["save_s"]} s, {self.log[name]["kb"]} KB'); return rows


def cancels(a):
    """every way out leaves nothing behind: no file, no change to the drawing"""
    got = []; a.p.on('download', lambda d: got.append(d.suggested_filename)); d0 = a.ev(DOC); out = {}
    def shut(n, f): a.p.click('#bIfc'); a.p.wait_for_selector('#ifcDlg'); f(); a.p.wait_for_timeout(700); out[n] = not a.p.query_selector('#ifcDlg') and not got and a.ev(DOC) == d0
    shut('Cancel', lambda: a.p.click('#ifcNo')); shut('Esc', lambda: a.p.keyboard.press('Escape')); shut('click outside', lambda: a.p.mouse.click(20, 450)); shut('the cross', lambda: a.p.click('#ifcX'))
    shut('keys do not reach the drawing', lambda: (a.p.keyboard.press('Backspace'), a.p.keyboard.press('w'), a.p.keyboard.press('Escape')))
    return out


def main():
    shutil.rmtree(OUT, ignore_errors=True); OUT.mkdir(); SHOTS.mkdir(exist_ok=True); before = sha(SRC), sha(ORIG); proj = json.loads(SRC.read_text())['project']; log = {}; done = {}
    port = e2e.free_port(); srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.25)
    errs = []
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', headless=True); new = lambda: Person(b, url, log)
            tower = new(); tower.open(SRC); tower.p.click(f'[data-level="{LEVEL}"]'); tower.p.wait_for_timeout(900); st = tower.state(); (OUT / 'suite-start.json').write_text(json.dumps(suite(st, proj)))

            print('1. the hotel room'); a = new(); a.open(OUT / 'suite-start.json'); a.json('suite'); done['cancel'] = cancels(a)
            a.ifc('suite', 'room-1-preview'); a.ifc('suite-again')
            c = new(); c.open(OUT / 'suite.json'); c.ifc('suite-reopened'); c.ctx.close()
            w = a.state()['walls']['wqfu3gl']; a.drag((w['x1'], 112), (w['x1'] - 3, 112)); a.key('Escape')      # drag the bathroom wall
            a.click(108.274278, 97.374114); a.p.fill('#dW', '42'); a.p.press('#dW', 'Enter'); a.key('Escape'); s1 = a.state(); done['suite edit'] = s1['walls']['wqfu3gl']['x1'] != w['x1'] and s1['doors'][DOOR]['width'] == 7
            a.json('suite-edited'); a.ifc('suite-edited', 'room-2-after-edit')
            c = new(); c.open(OUT / 'suite-edited.json'); c.ifc('suite-edited-reopened'); c.ctx.close()
            R = 1186 / 152.4; k = R * .7071; a.click(60.603672 - k, 98.005247 - k)      # pick the curved glass, then the straight glass after it
            a.click(52.821522, 110, mods=('Shift',)); a.ifc('suite-part', 'room-3-selected-walls'); a.key('Escape'); errs += a.errors; a.ctx.close()

            print('2. a studio drawn from nothing'); a = new(); a.off = (-54, -30); x0, y0, x1, y1 = 30, 14, 70, 44
            if a.p.is_visible('#bProj'): a.p.click('#bProj')      # north is kept in the Project panel
            for _ in range(3): a.p.click('#nR')      # north, three presses of 45 degrees
            a.key('w'); a.click(x0, y0); a.click(x1, y0); a.click(x1, y1); a.click(x0, y1); a.click(x0, y0); a.key('Escape'); a.key('Escape'); a.key('v')
            W = lambda: a.state()['walls']; at = lambda x, y: next(i for i, q in W().items() if abs((q['x1'] + q['x2']) / 2 + 54 - x) < 1.5 and abs((q['y1'] + q['y2']) / 2 + 30 - y) < 1.5)
            a.click(x0, 29); a.p.select_option('#wKind', 'curtain'); a.key('Escape')      # the west wall becomes a curtain wall
            a.key('w'); a.click(54, y0); a.click(54, 30); a.key('a'); a.click(60, 36); a.key('Escape'); a.key('Escape'); a.key('v')      # a partition that bends
            a.key('c'); [a.click(*q) for q in ((34, 38), (40, 35), (45, 38), (50, 36))]; a.key('Enter'); a.key('v')      # a free curve
            a.key('w'); a.click(x1, 20); a.click(80, 20); a.click(80, 36); a.click(x1, 36); a.key('Escape'); a.key('Escape'); a.key('v')      # a terrace
            for q in ((75, 20), (80, 28), (75, 36)): a.click(*q); a.p.select_option('#wKind', 'guard'); a.key('Escape')
            a.key('w'); a.click(54, 24); a.click(x1, 24); a.key('Escape'); a.key('Escape'); a.key('v'); a.click(62, 24); a.p.select_option('#wKind', 'glass'); a.key('Escape')      # a glass partition
            a.p.mouse.dblclick(*a.scr(44, y1)); a.key('Escape'); a.p.mouse.dblclick(*a.scr(62, 24)); a.key('Escape'); a.p.mouse.dblclick(*a.scr(x1, 30)); a.key('Escape')      # doors: front, in the glass, to the terrace
            for q in ((42, y0), (62, y0), (60, y1)): a.p.keyboard.down('Alt'); a.p.mouse.dblclick(*a.scr(*q)); a.p.keyboard.up('Alt'); a.key('Escape')      # windows
            a.p.click('#bFit'); a.p.wait_for_timeout(200); a.p.click('#catOpen'); s = a.p.query_selector('[data-type="sofa"]'); s.hover(); a.p.mouse.down(); a.p.mouse.move(*a.scr(40, 24), steps=8); a.p.mouse.up(); a.key('Escape')
            s0 = a.state(); done['studio drawn'] = {'walls': len(s0['walls']), 'kinds': sorted({q.get('kind', 'wall') for q in s0['walls'].values()}), 'doors': len(s0['doors']), 'windows': len(s0['wins']), 'furniture': len(s0['furn']), 'north': s0['site']['north']}
            a.p.screenshot(path=str(SHOTS / 'studio-0-drawing.png')); a.json('studio'); a.ifc('studio', 'studio-1-preview')
            e = at(x1, 29); a.drag((x1, 41), (x1 + 4, 41)); a.key('Escape')
            done['studio edit'] = abs(W()[e]['x1'] + 54 - (x1 + 4)) < .01; a.json('studio-edited'); a.ifc('studio-edited')
            c = new(); c.open(OUT / 'studio-edited.json'); c.ifc('studio-edited-reopened'); c.ctx.close()
            a.p.click('[title="Undo (Cmd+Z)"]'); a.ifc('studio-undone'); errs += a.errors; a.ctx.close()

            print('3. every level of a copy of the hotel'); full = {}
            for n, i in enumerate(proj['levelOrder'], 1):
                if tower.ev('__rg.project.activeLevel') != i: tower.p.click(f'[data-level="{i}"]'); tower.p.wait_for_timeout(900)
                full[n] = i; tower.json(f'tower-L{n}'); tower.ifc(f'tower-L{n}', 'hotel-level-3-preview' if n == 3 else None)
            # stop it half way: the window closes, no file comes
            got = []; tower.p.on('download', lambda d: got.append(1)); tower.p.click('#bIfc'); tower.p.wait_for_selector('#ifcDlg'); tower.p.click('#ifcGo'); tower.p.wait_for_function("/%/.test(document.querySelector('#ifcGo')?.textContent || '')", polling=10); seen = tower.p.inner_text('#ifcGo'); tower.p.keyboard.press('Escape'); tower.p.wait_for_timeout(2500)
            done['cancel']['while writing (at ' + seen + ')'] = not got and not tower.p.query_selector('#ifcDlg'); errs += tower.errors; b.close()
    finally: srv.terminate()
    after = sha(SRC), sha(ORIG); (OUT / 'run.json').write_text(json.dumps({'log': log, 'done': done}, indent=1)); print(json.dumps(done, indent=1)); print('originals unchanged:', before == after); print('page errors:', errs or 'none')
    assert before == after and not errs


if __name__ == '__main__': main()
