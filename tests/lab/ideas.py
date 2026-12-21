"""The five ideas on lab/ideas/, used with a real mouse and real keys.
   python3 tools/serve.py 8801   then   ~/.venvs/stroom-e2e/bin/python tests/lab/ideas.py [port]"""
import sys
from playwright.sync_api import sync_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8801'; URL = f'http://localhost:{PORT}/lab/ideas/index.html'; bad = []; n = 0
def ok(name, v, more=''):
    global n; n += 1
    if not v: bad.append(name)
    print(('  ok    ' if v else '  FAIL  ') + name + (f'   {more}' if more != '' else ''))
with sync_playwright() as p:
    B = p.chromium.launch(channel='chrome', args=['--use-angle=metal']); err = []
    for dark in (0, 1):
        print('\nDark' if dark else '\nLight'); g = B.new_context(viewport={'width': 1440, 'height': 900}).new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.on('console', lambda m: err.append(m.text) if m.type == 'error' else None)
        g.goto(f'{URL}?dark={dark}'); g.wait_for_function('window.lab && lab.ready && lab.ed.names_.list'); g.wait_for_timeout(500); E = lambda s: g.evaluate(f'() => {{ const e = lab.ed; return {s}; }}')
        at = lambda name: g.evaluate("(n) => { const e = lab.ed, L = e.pieces.filter((p) => p.asset.includes(n)).map((p) => [p, ...e.px([p.x, p.y])]).filter(([p, x, y]) => x > 700 && x < 1040 && y > 300 && y < 600); const q = L[0]; return [q[1], q[2], q[0].id]; }", name)
        # names: whole, on clear floor, and apart from each other
        ok('every bedroom has its name', E("e.names_.rooms.filter((q) => /^Bedroom/.test(q.r.name)).every((q) => e.names_.list.some((n) => n.id === q.r.id))"), E('e.names_.list.length'))
        ok('no name lies on furniture', E("e.names_.list.every((n) => { const s = e.view.scale, w = (n.up ? 11 : n.w) / 2 / s, h = (n.up || n.rows.length * 13 - 3) / 2 / s; return !e.pieces.some((p) => { const C = e.corners(p), X = C.map((c) => c[0]), Y = C.map((c) => c[1]); return Math.min(...X) < n.x + w && Math.max(...X) > n.x - w && Math.min(...Y) < n.y + h && Math.max(...Y) > n.y - h; }); })"))
        # pointer
        x, y, bed = at('bed'); g.mouse.move(700, 480); g.wait_for_timeout(120); a = E('e.cv.style.cursor'); g.mouse.move(x, y, steps=4); g.wait_for_timeout(350); c = E('e.cv.style.cursor')
        ok('the pointer is a system cursor with our picture, and changes over a bed', 'url(' in a and 'url(' in c and a != c); ok('the brackets close on what is under it', E('e.grip.q?.id') == bed and E('Math.abs(e.grip.q.x - e.px([e.pieces.find((p) => p.id === e.grip.q.id).x, 0])[0]) < 0.5'))
        g.mouse.move(800, 317, steps=3); g.wait_for_timeout(300); ok('a wall is held across its thickness', E('e.grip.q?.wall') is True and abs(E('e.grip.q.h') - 11 - E('e.grip.q.h0 * e.view.scale')) < 0.1)
        # lens
        g.mouse.move(x, y, steps=3); g.keyboard.down('z'); g.wait_for_timeout(500); ok('Z brings the lens, and it says what is under it', E('e.lens_.z') == 1 and g.locator('.lens-t.on').count() == 1, g.locator('.lens-t').inner_text().replace('\n', ' '))
        ok('what it shows is drawn at that size, not enlarged', abs(E('e.lens_.at.scale') - E('e.power')) < 1e-6, f"{E('e.power / e.view.scale'):.1f} times"); g.keyboard.up('z'); g.wait_for_timeout(500); ok('letting go takes it away', E('e.lens_.z') == 0 and g.locator('.lens-p').is_hidden())
        # stepping in and out, distances
        v = E('({ ...e.view })'); g.mouse.dblclick(1000, 470); g.wait_for_timeout(1100); ok('a double-click steps into the room', E('e.focus?.a') == 1 and E('e.view.scale') > v['scale'] * 3, E('e.focus?.r.name'))
        g.keyboard.down('Alt'); g.mouse.move(700, 470, steps=3); g.wait_for_timeout(150); s = E('e.spans().map((s) => s.d * 6)'); ok('Option measures the room both ways', len(s) == 2 and all(100 < d < 300 for d in s), [round(d, 1) for d in s])
        g.mouse.move(870, 380, steps=3); g.wait_for_timeout(150); s = E('e.spans().map((s) => s.d * 6)'); ok('and the clear space round a bed, never through a wall', E("e.hover?.kind") == 'piece' and len(s) == 3 and all(d > 24 for d in s), [round(d, 1) for d in s]); g.keyboard.up('Alt'); g.wait_for_timeout(120); ok('letting go ends it', not E('e.tapeOn'))
        g.keyboard.press('Escape'); g.wait_for_timeout(1000); ok('Escape goes back to the same view', E('e.focus') is None and all(abs(E(f'e.view.{k}') - v[k]) < 1e-6 for k in v))
        # the editor still works underneath
        q = E(f"(() => {{ const p = e.pieces.find((q) => q.id === '{bed}'); return [p.x, p.y]; }})()"); g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x - 60, y + 20, steps=6); g.wait_for_timeout(60); m = E('e.cv.style.cursor'); g.mouse.up(); g.wait_for_timeout(500); r = E(f"(() => {{ const p = e.pieces.find((q) => q.id === '{bed}'); return [p.x, p.y]; }})()"); ok('a bed can still be dragged', r != q and m != c); g.keyboard.press('Meta+z'); g.wait_for_timeout(300); ok('and undone', E(f"(() => {{ const p = e.pieces.find((q) => q.id === '{bed}'); return [p.x, p.y]; }})()") == q)
        g.keyboard.press('Escape'); g.keyboard.press('w'); g.wait_for_timeout(100); ok('the wall tool has the cross', E('e.tool') == 'wall' and 'crosshair' in E('e.cv.style.cursor')); k = E('Object.keys(e.state.walls).length'); g.mouse.click(640, 400); g.mouse.click(700, 400); g.wait_for_timeout(200); ok('and still draws a wall', E('Object.keys(e.state.walls).length') == k + 1); g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.keyboard.press('Meta+z'); g.wait_for_function('lab.ed.drawn >= lab.ed.rev && !lab.ed.waiting', timeout=15000)
        # without
        b = g.locator('.cmp').bounding_box(); g.mouse.move(b['x'] + 40, b['y'] + 15); g.mouse.down(); g.wait_for_timeout(500); w = E("[...document.querySelectorAll('.idea')].every((b) => b.getAttribute('aria-checked') === 'false')"); g.mouse.up(); g.wait_for_timeout(300); ok('holding the last button shows it without, letting go brings it back', w and E("e.is('names')"))
        ok('every switch works from the keyboard', g.evaluate("() => { const b = document.querySelector('.idea[data-k=lens]'); b.focus(); const a = b.getAttribute('aria-checked'); b.click(); const c = b.getAttribute('aria-checked'); b.click(); return a !== c; }"))
        g.wait_for_timeout(900); ok('nothing is drawn at rest', E("(async () => { let n = 0; const f = e.frame, G = lab.glass.frames; e.frame = function () { n++; f.call(this); }; await new Promise((r) => setTimeout(r, 1500)); e.frame = f; return n + lab.glass.frames - G; })()") == 0)
        for k in ('lens', 'tape'):
            g.evaluate(f"() => {{ lab.ed.use('{k}', true); window.T = []; window.on = 1; let l = performance.now(); const s = (n) => {{ T.push(n - l); l = n; if (on) requestAnimationFrame(s); }}; requestAnimationFrame(s); }}")
            for i in range(90): g.mouse.move(480 + 5 * i, 300 + (i * 7 % 200)); g.wait_for_timeout(8)
            t = g.evaluate("() => { on = 0; const t = T.slice(3).sort((a, b) => a - b); return [t[t.length >> 1], t.at(-1)]; }"); ok(f'{k}: 60 pictures a second while moving', t[0] < 17.5 and t[1] < 34, [round(q, 1) for q in t]); g.evaluate(f"() => lab.ed.use('{k}', false)")
        g.close()
    g = B.new_context(viewport={'width': 1024, 'height': 680}, reduced_motion='reduce').new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.goto(URL); g.wait_for_function('window.lab && lab.ready && lab.ed.names_.list'); g.wait_for_timeout(400); g.evaluate("async () => { const { DRAWINGS } = await import('/lab/studio/editor.js'); await lab.take(DRAWINGS[1]); }"); g.wait_for_timeout(1500); print('\nSmall window, less motion, the other drawing'); ok('it opens with its own rooms', g.evaluate("lab.ed.rooms.length > 1 && lab.ed.names_.list.length > 0"), g.evaluate('lab.ed.names_.list.length')); g.screenshot(path=sys.argv[2]) if len(sys.argv) > 2 else None
    ok('no errors on the page', not err, err[:2]); B.close()
print(f'\n{n - len(bad)} of {n} pass'); sys.exit(1 if bad else 0)
