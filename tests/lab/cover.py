"""How much of the window each concept's panels cover, and whether panels overlap, in four states and three window sizes."""
import json
from playwright.sync_api import sync_playwright
M = """() => { const s = lab.stage.getBoundingClientRect(), P = [...lab.glass.panels.values()].filter((p) => !p.el.hidden && getComputedStyle(p.el).visibility !== 'hidden').map((p) => [p.el.className.replace(/panel|gl/g, '').trim(), p.el.getBoundingClientRect()]); let hit = 0, n = 0; for (let y = s.top + 2; y < s.bottom; y += 4) for (let x = s.left + 2; x < s.right; x += 4) { n++; if (P.some(([, r]) => x > r.left && x < r.right && y > r.top && y < r.bottom)) hit++; }
  const bad = []; P.forEach(([a, r], i) => { if (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1) bad.push(a + ' leaves the window'); P.slice(i + 1).forEach(([b, q]) => { const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top); if (w > 2 && h > 2) bad.push(`${a} x ${b} ${Math.round(w)}x${Math.round(h)}`); }); }); return [Math.round(1000 * hit / n) / 10, bad]; }"""
S = {'idle': "lab.ed.escape(true)", 'selected': "const p = lab.ed.pieces.find((q) => q.x > 100 && q.x < 160 && q.y > 70 && q.y < 100); lab.ed.fit([40, 60, 174, 144]); lab.ed.select({ kind: 'piece', id: p.id })", 'library': "lab.ed.select(null); lab.run('bed')", 'elevation': "lab.close(); lab.run('elevation')"}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu']); out = {}
    for w, h in ((1440, 900), (1180, 760), (1024, 680)):
        for k in 'abc':
            g = b.new_page(viewport={'width': w, 'height': h}); g.goto(f'http://localhost:8797/lab/index.html#concept-{k}'); g.wait_for_function('window.lab && lab.home && lab.ed.A'); g.wait_for_timeout(400); r = {}
            for n, js in S.items(): g.evaluate('() => {' + js + '}'); g.wait_for_timeout(500); r[n] = g.evaluate(M)
            print(w, h, k, {n: v[0] for n, v in r.items()}, {n: v[1] for n, v in r.items() if v[1]}); out[f'{w} {k}'] = r; g.close()
    json.dump(out, open('docs/design-lab/cover.json', 'w'), indent=1); b.close()
