#!/usr/bin/env python3
"""Stair example 01 put right by the building code, in the app as anybody sees it: opened, code advice switched on, the stair picked, "Fix all" tapped, saved (CLAUDE.md, HARD RULE: nothing is changed by the script itself).
The photo it is made after has no landing and no handrail, so 01-benchmark stays as it is and this is a second file beside it.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/stairs_to_code.py [pictures]      OUT=folder writes elsewhere.   The sizes are test choices: this is not a real building, and what the app calls code is advice"""
import json, sys, time
import stairs_benchmark as B
from stairs_benchmark import OUT, T, X0, X1, Y0, Y1, Bench, look, sync_playwright
NAME = '01-benchmark-to-code'; SRC = OUT / '01-benchmark.stroom.json'
if not SRC.exists(): SRC = B.ROOT / 'docs/geometry/examples/stairs/01-benchmark.stroom.json'
STAIR = "(() => { const p = __rg.A.stairs.find((q) => q.frames), f = (v) => +v.toFixed(2); return { risers: p.n, riser: f(p.R), tread: f(p.T), climbs: p.flights, landings: p.landings.map((l) => f(l.depth)), foot: p.frames[0].s.map(f), top: p.frames.at(-1).e.map(f), said: __rg.A.checks.filter((c) => c.stair).map((c) => c.msg) }; })()"

def fix(h):
    f = lambda s: OUT / f'{NAME}-{s}.png'; OUT.mkdir(parents=True, exist_ok=True); r = {}; h.p.set_input_files('#file', str(SRC)); h.w(1500); h.level(1); h.work('fix')
    h.p.locator('.dock .ti[data-k=check]').click(); h.w(500); h.p.locator('.tac').get_by_text('Code advice', exact=True).click(); h.w(800); h.hit('Escape'); h.tap((9, -1)); h.p.wait_for_function("() => [...document.querySelectorAll('.ctx .sug')].some((b) => /^Fix all/.test(b.textContent.trim()))", timeout=90000); r['before'] = h.ev(STAIR); h.w(400)
    b = h.p.locator('.ctx .sug').last; r['offered'] = [b.inner_text(), b.get_attribute('data-tip')]; h.p.screenshot(path=f('card')); b.click(); h.w(900); h.work('look'); r['count'] = h.count['fix']
    h.p.wait_for_function('() => !__rg.studio.api.pull.checking', timeout=120000); r['after'] = h.ev(STAIR); r['checks'] = h.checks(); h.hit('Escape'); r['ifc'] = T.ifc(h, '01')
    with h.p.expect_download() as d: h.press('#sJob'); h.press('#mSave')
    d.value.save_as(OUT / f'{NAME}.stroom.json'); return r
def pictures(h):
    f = lambda s: OUT / f'{NAME}-{s}.png'; r = {}; h.p.set_input_files('#file', str(OUT / f'{NAME}.stroom.json')); h.w(1500); h.level(1); h.p.set_viewport_size({'width': 1440, 'height': 900}); h.hit('0'); h.w(900)
    u, v = h.at(2 * X0, 2 * Y0), h.at(2 * X1, 2 * Y1); r['plan'] = T.window(h, f('plan'), (u[0] - 60, u[1] - 25, v[0] + 30, v[1] + 25)); h.level(0)
    for s, turn, tilt, lo, hi in B.VIEWS: r[s] = look(h, f(s), False, turn, tilt, lo, hi); print(s, r[s], flush=True)
    return r

def main():
    s = B.socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = B.subprocess.Popen(['python3', str(B.ROOT / 'tools/serve.py'), str(port)], cwd=B.ROOT, stdout=B.subprocess.DEVNULL, stderr=B.subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; r = {}; t = time.time()
    for _ in range(80):
        try: B.urllib.request.urlopen(url, timeout=1); break
        except OSError: time.sleep(.1)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); new = lambda **k: Bench(b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True, **k), url)
            if 'pictures' in sys.argv: q = new(device_scale_factor=2); q.start(); pictures(q); r['errors'] = q.errors; b.close(); return bool(q.errors)
            h = new(); h.start(); r.update(fix(h)); print(json.dumps(r, indent=1, ensure_ascii=False), flush=True); was = h.ev(T.SAME); h.p.context.close(); q = new(device_scale_factor=2); q.start(); q.p.set_input_files('#file', str(OUT / f'{NAME}.stroom.json')); q.w(2500); q.level(1); q.w(500); r['opens the same'] = q.ev(T.SAME) == was; print('opens the same', r['opens the same'], flush=True); q.p.context.close()
            q = new(device_scale_factor=2); q.start(); pictures(q); r['errors'] = h.errors + q.errors; b.close()
    finally: srv.terminate(); print('errors', r.get('errors'), round(time.time() - t), 's', flush=True)
    return bool(r.get('checks')) or r.get('after', {}).get('said') != []
if __name__ == '__main__': sys.exit(main())
