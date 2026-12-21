"""BAY-06: do plans made before the change open exactly as they did? Every branch and level of each file, every step, by the old code and the new.
  python tests/bench/bay06_replay.py OLD_ROOT NEW_ROOT FILE [FILE ...]"""
import json, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
srv = [subprocess.Popen([sys.executable, 'tools/serve.py', str(p)], cwd=r, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) for r, p in ((sys.argv[1], 9751), (sys.argv[2], 9752))]; time.sleep(1.5)
JS = """async (docs) => { const M = await import('/src/model.js'); const h = (t) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return [a >>> 0, b >>> 0, t.length].join('.'); }, out = [];
  for (const [name, doc] of docs) { const found = []; const walk = (x) => { if (!x || typeof x !== 'object') return; if (x.branches && x.current) for (const [b, B] of Object.entries(x.branches)) if (Array.isArray(B.ops)) found.push([b, x, B]); Object.values(x).forEach(walk); }; walk(doc);
    let steps = 0, rows = 0, bad = 0; const sig = []; for (const [b, x, B] of found) { const s = { shell: x.shell || { open: true, w: 0, h: 0 }, site: {}, walls: {}, doors: {}, wins: {}, furn: {}, groups: {}, stairs: {}, rooms: {} }; for (const op of B.ops) { try { M.applyOp(s, structuredClone(op)); } catch (e) { sig.push('E:' + e.message); bad++; } steps++; if (s.rows) { rows++; sig.push(h(JSON.stringify(s))); } } sig.push(h(JSON.stringify(s))); }
    out.push([name, found.length, steps, rows, h(sig.join()), bad]); } return out; }"""
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); docs = [[Path(f).parent.name + '/' + Path(f).name, json.loads(Path(f).read_text())] for f in sys.argv[3:]]; R = []
        for port in (9751, 9752): p = b.new_page(); p.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort()); p.goto(f'http://127.0.0.1:{port}/tools/'); R.append(p.evaluate(JS, docs))
        bad = 0
        for x, y in zip(*R): same = x == y; bad += not same; print('same' if same else 'DIFFERENT', x[0], f'{x[1]} histories, {x[2]} steps, {x[3]} of them with a row, {x[5]} errors')
        print(f'{len(docs) - bad} of {len(docs)} the same'); b.close(); sys.exit(bool(bad))
finally: [s.terminate() for s in srv]
