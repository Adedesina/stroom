"""Floating Studio, used with a real mouse and real keys, on two drawings. Each fault written down in the first report has its own checks.
   python3 tools/serve.py 8801   then   ~/.venvs/stroom-e2e/bin/python tests/lab/studio.py [port]"""
import base64, math, sys
from playwright.sync_api import sync_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8801'; URL = f'http://localhost:{PORT}/lab/index.html'; bad = []; n = 0
def ok(name, v, more=''):
    global n; n += 1
    if not v: bad.append(name)
    print(('  ok    ' if v else '  FAIL  ') + name + (f'   {more}' if more != '' else ''))
NEAR = "()=>{const e=lab.ed,b=e.bounds(); e.view={scale:7.2,ox:-(b[0]-2)*7.2,oy:-(b[1]-3)*7.2}; e.stale=true; e.paint(); e.emit('view');}"
OVER = "() => { const t = document.querySelector('.tip.on'); if (!t) return null; const r = t.getBoundingClientRect(); return [...document.querySelectorAll('.studio button, .studio input')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && getComputedStyle(b).visibility !== 'hidden' && !b.closest('.ov') && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((b) => b.getAttribute('aria-label') || b.textContent); }"
COVER = "() => { const b = lab.ed.selBox(), s = lab.stage.getBoundingClientRect(); return b ? [...lab.glass.panels.keys()].filter((p) => { const r = p.getBoundingClientRect(), v = getComputedStyle(p); return !p.hidden && v.visibility !== 'hidden' && v.opacity > .1 && r.left - s.left < b.x + b.w && r.right - s.left > b.x && r.top - s.top < b.y + b.h && r.bottom - s.top > b.y; }).map((p) => p.className) : ['nothing selected']; }"
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu']); err = []
    def studio(drawing='sediment', w=1440, h=900, **kw):
        c = b.new_context(viewport={'width': w, 'height': h}, **kw); g = c.new_page(); g.on('pageerror', lambda e: err.append(str(e))); g.on('console', lambda m: err.append(m.text) if m.type == 'error' else None)
        g.goto(f'{URL}#studio-before?drawing={drawing}'); g.wait_for_function('window.lab && lab.ready', timeout=20000); g.wait_for_timeout(500); return g
    E = lambda g, s: g.evaluate(f'() => {{ const e = lab.ed; return {s}; }}')
    def mid(g, sel): q = g.locator(sel).first.bounding_box(); return q['x'] + q['width'] / 2, q['y'] + q['height'] / 2
    settled = lambda g: (g.wait_for_function('lab.ed.drawn >= lab.ed.rev && !lab.ed.waiting', timeout=15000), g.wait_for_timeout(60))
    def wall_at(g): return E(g, "(() => { const w = Object.values(e.state.walls).at(-1), a = e.px([w.x1, w.y1]), b = e.px([w.x2, w.y2]); return [a[0] * .44 + b[0] * .56, a[1] * .44 + b[1] * .56]; })()")
    dark = lambda g, x, y: g.evaluate("([x, y]) => { const c = lab.ed.cv, d = lab.ed.dpr; const q = c.getContext('2d').getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data; return q[0] < 70; }", [x, y])

    for D in ('sediment', 'rec'):
        print(f'\n{D}'); g = studio(D); g.evaluate(NEAR) if D == 'sediment' else None; g.wait_for_timeout(500)
        print(' The bar'); T = g.locator('.dock .t'); ok('six tools, each a drawing with its name', T.count() == 6 and all(T.nth(i).locator('svg').count() and T.nth(i).inner_text().strip() for i in range(6)), T.all_inner_texts())
        ok('everything in the bar is built', g.evaluate("async () => { const { LIVE } = await import('/lab/icons/icons.js'); const { GROUPS } = await import('/lab/studio/dock.js'); return GROUPS.flatMap((x) => x.tools).every((t) => LIVE[t]); }"))
        g.mouse.move(*mid(g, '[data-g=walls] .t')); g.mouse.down(); g.wait_for_timeout(420); g.mouse.up(); ok('holding a tool brings out its family', g.locator('.fam-fly .t').count() == 2); g.mouse.click(*mid(g, '.fam-fly [data-tool=arc]')); ok('a tool is taken from it and it closes', E(g, 'e.tool') == 'arc' and not g.locator('.fam-fly').count()); g.keyboard.press('Escape'); g.keyboard.press('Escape')
        g.keyboard.press('Shift+W'); g.wait_for_timeout(300); ok('Shift and the letter bring it out, and the keyboard is in it', g.evaluate("!!document.activeElement.closest('.fam-fly')")); g.keyboard.press('1'); ok('a digit takes one', E(g, 'e.tool') == 'wall'); g.keyboard.press('Escape'); g.keyboard.press('v')

        print(' Report 6: a label never covers a control'); hits = {}; seen = 0
        for i in range(g.locator('.panel [data-tip]').count()):
            q = g.locator('.panel [data-tip]').nth(i)
            if not q.is_visible(): continue
            x = q.bounding_box(); g.mouse.move(700, 450); g.wait_for_timeout(320); g.mouse.move(x['x'] + x['width'] / 2, x['y'] + x['height'] / 2); g.wait_for_timeout(480); r = g.evaluate(OVER); seen += r is not None
            if r: hits[q.get_attribute('data-tip')] = r
        ok('with the mouse', not hits and seen > 8, hits or f'{seen} labels'); hits = {}; seen = 0; g.mouse.move(700, 450); E(g, 'e.cv.focus()')
        for i in range(24):
            g.keyboard.press('Tab'); g.wait_for_timeout(30); r = g.evaluate(OVER); seen += r is not None
            if r: hits[i] = r
        g.keyboard.press('v')
        for k in 'WOML':
            g.locator('[data-g=select] .t').focus(); g.keyboard.press(f'Shift+{k}'); g.wait_for_timeout(120); r = g.evaluate(OVER)
            if r: hits[k] = r
            g.keyboard.press('ArrowRight'); g.wait_for_timeout(60); r = g.evaluate(OVER)
            if r: hits[k + '2'] = r
            g.keyboard.press('Escape')
        ok('with the keyboard, also with a family open', not hits, hits or f'{seen} labels')

        print(' Report 7: a wall does not stop the page')
        g.keyboard.press('Escape'); g.keyboard.press('v'); n0 = E(g, 'Object.keys(e.state.walls).length'); A, Z = ((640, 690), (790, 690)) if D == 'sediment' else ((640, 300), (790, 300)); mx = (A[0] + Z[0]) / 2 + 9
        g.evaluate("() => { window.gaps = []; let t = performance.now(); const f = () => { const n = performance.now(); gaps.push(n - t); t = n; window.raf = requestAnimationFrame(f); }; f(); }"); g.keyboard.press('w'); g.mouse.click(*A); g.mouse.move(*Z, steps=6); g.mouse.click(*Z); g.wait_for_timeout(40); early = E(g, 'e.drawn < e.rev'); mx, my = wall_at(g); ok('it is on the screen at once, before the engine has answered', dark(g, mx, my) and early); settled(g); worst = g.evaluate("() => { cancelAnimationFrame(raf); return Math.max(...gaps.slice(2)); }"); ms = E(g, 'e.stat.solve')
        ok('no frame waited for the engine', worst < 60, f'longest frame {worst:.0f} ms; the engine took {ms:.0f} ms'); ok('and it is still there after', dark(g, mx, my) and E(g, 'e.wet.size') == 0 and E(g, 'Object.keys(e.state.walls).length') == n0 + 1); g.keyboard.press('Escape'); g.keyboard.press('Escape')
        g.keyboard.press('Meta+z'); settled(g); ok('undo takes it away', not dark(g, mx, my) and E(g, 'Object.keys(e.state.walls).length') == n0); g.keyboard.press('Meta+Shift+z'); g.wait_for_timeout(50); ok('redo shows it at once', dark(g, mx, my)); settled(g)
        g.keyboard.press('v'); g.mouse.click(mx, my); g.wait_for_timeout(150); ok('it can be picked', E(g, "e.sel?.kind") == 'wall'); ok('and its properties are beside it, not on it', g.locator('.ctx').is_visible() and not [c for c in g.evaluate(COVER) if 'ctx' in c], g.evaluate(COVER)); g.keyboard.press('Delete'); g.wait_for_timeout(700); settled(g); ok('Delete takes it away', not dark(g, mx, my))

        print(' Furniture'); g.keyboard.press('Escape'); g.mouse.click(*mid(g, '[data-g=furniture] .t')); g.wait_for_timeout(400); ok('the shelf opens, one row high', g.locator('.shelf .pc').count() == 69 and g.locator('.shelf-p').bounding_box()['height'] < 160, f"{g.locator('.shelf-p').bounding_box()['height']:.0f} px"); ok('only one tool looks switched on', g.locator('.dock .t[aria-pressed=true]').count() == 1)
        ok('no picture has a background', g.evaluate("() => { const c = document.querySelector('.shelf canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let clear = 0; for (let i = 3; i < d.length; i += 4) clear += d[i] === 0; return clear / (d.length / 4) > .6 && [...document.querySelectorAll('.shelf, .shelf .pieces, .shelf .pc, .shelf canvas')].every((e) => ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(e).backgroundColor)); }"))
        g.mouse.click(*mid(g, '.shelf [aria-label="More rows, sizes and detail"]')); g.wait_for_timeout(250); ok('more rows come only when asked', g.locator('.shelf-p').bounding_box()['height'] > 300); g.mouse.click(*mid(g, '.shelf [aria-label="More rows, sizes and detail"]')); g.wait_for_timeout(200)
        g.locator('.shelf .find').fill('lounge'); g.wait_for_timeout(200); k0 = E(g, 'e.pieces.length'); spot = (640, 640) if D == 'sediment' else (500, 330); ok('search finds one by name', g.locator('.pc').count() == 1); g.mouse.click(*mid(g, '.pc')); g.mouse.move(*spot, steps=5); g.wait_for_timeout(120); ok('it is in the hand, drawn on the plan, and the shelf has stepped aside', E(g, '!!e.ghost?.seen') and not g.locator('.shelf-p').is_visible())
        g.keyboard.press('r'); ok('R turns it a quarter', abs(E(g, 'e.ghost.ang') - math.pi / 2) < 1e-6); g.mouse.click(*spot); g.wait_for_timeout(150); ok('a click puts it down and the shelf returns', E(g, 'e.pieces.length') == k0 + 1 and g.locator('.shelf-p').is_visible())
        ok('it is the same lines as its picture', g.evaluate("async () => { const a = await import('/lab/scene/assets.js'), p = lab.ed.pieces.at(-1), q = a.pieceOf('lounge'); return a.linesOf('lounge', p.w, p.d) === a.linesOf('lounge', q.w, q.d); }"))
        g.locator('.shelf .find').fill(''); g.mouse.click(*mid(g, '.shelf .tx:text("Recent")')); g.wait_for_timeout(200); ok('it is among the recent ones', g.locator('.pc').first.get_attribute('data-id') == 'lounge'); g.locator('.pc').first.hover(); g.mouse.click(*mid(g, '.pc .fv')); g.mouse.click(*mid(g, '.shelf [aria-label=Favorites]')); g.wait_for_timeout(200); ok('a star keeps it among the favourites', g.locator('.pc').count() == 1)
        g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.keyboard.press('Escape'); settled(g)

        print(' Turning, as Stroom can store it'); g.evaluate("() => { const e = lab.ed, p = e.pieces.at(-1); e.select({ kind: 'piece', id: p.id }); }"); g.wait_for_timeout(250); ok('no panel covers the piece', not g.evaluate(COVER), g.evaluate(COVER)); t = mid(g, '[data-shape=turn]'); c = E(g, 'e.px([e.pieces.at(-1).x, e.pieces.at(-1).y])')
        def turn(to, alt=False):
            t = mid(g, '[data-shape=turn]'); g.mouse.move(*t); g.mouse.down(); g.keyboard.down('Alt') if alt else None; g.mouse.move(*to, steps=8); g.mouse.up(); g.keyboard.up('Alt') if alt else None; g.wait_for_timeout(150); return math.degrees(E(g, 'e.pieces.at(-1).ang')) % 360
        a = turn((c[0] + 22, c[1] + 80)); ok('the handle goes to quarter turns', min(a % 90, 90 - a % 90) < 1e-6, f'{a:.1f} degrees'); a = turn((c[0] + 70, c[1] + 40), True); ok('Alt turns it freely', min(a % 90, 90 - a % 90) > 5, f'{a:.1f} degrees'); ok('and then the panel says what Stroom will store', g.locator('.ctx .note').is_visible() and 'quarter turns' in g.locator('.ctx .note').inner_text()); g.mouse.click(*mid(g, '.ctx .ln')); g.wait_for_timeout(150); a = math.degrees(E(g, 'e.pieces.at(-1).ang')) % 360; ok('one press puts it right', min(a % 90, 90 - a % 90) < 1e-6 and not g.locator('.ctx .note').count())
        ok('every piece goes to the engine and comes back the same', g.evaluate("async () => { const { toEngine } = await import('/lab/studio/editor.js'); return lab.ed.pieces.every((p) => { const f = toEngine(p, {}), o = f.furn.rot % 2, W = o ? p.d : p.w, H = o ? p.w : p.d; return f.exact && Number.isInteger(f.furn.rot) && f.furn.rot >= 0 && f.furn.rot < 4 && Math.abs(f.furn.x + W / 12 - p.x) < 1e-3 && Math.abs(f.furn.y + H / 12 - p.y) < 1e-3; }); }")); g.keyboard.press('Escape'); g.keyboard.press('Escape')

        print(' Report 4: the tools at the pointer')
        g.evaluate("() => lab.ed.select(null)"); at = (560, 500) if D == 'sediment' else (700, 250); g.mouse.click(*at, button='right'); g.wait_for_timeout(350); B = g.locator('.dial [role=menuitem]'); ok('a right click brings them', 4 <= B.count() <= 8, B.count()); ok('one ring, one ink', g.evaluate("new Set([...document.querySelectorAll('.dial .b .ico')].map((i) => getComputedStyle(i).color)).size") == 1)
        ok('only what works is in it', g.evaluate("() => lab.dial.L.every((q) => typeof q.run === 'function')")); B.nth(1).hover(); ok('its name is written under the ring', g.locator('.dial-name').inner_text() == B.nth(1).get_attribute('aria-label')); g.keyboard.press('Escape'); ok('Escape puts them away', not g.locator('.dial').count())
        g.evaluate("() => { const e = lab.ed, p = e.pieces.at(-1); e.select({ kind: 'piece', id: p.id }); }"); c = E(g, 'e.px([e.pieces.at(-1).x, e.pieces.at(-1).y])'); k0 = E(g, 'e.pieces.length'); g.mouse.click(*c, button='right'); g.wait_for_timeout(300); ok('on a piece they are about the piece', 'Duplicate' in [B.nth(i).get_attribute('aria-label') for i in range(B.count())]); g.mouse.click(*mid(g, '.dial [aria-label=Delete]')); g.wait_for_timeout(200); ok('and they work', E(g, 'e.pieces.length') == k0 - 1 and not g.locator('.dial').count()); g.keyboard.press('Meta+z')
        d = E(g, "(() => { const s = e.A.doors.filter((d) => e.state.doors[d.id]).map((d) => [d.id, ...e.px(d.mid || d.hingeP)]).filter((q) => q[1] > 200 && q[1] < 1100 && q[2] > 150 && q[2] < 700 && e.hit({ x: q[1], y: q[2] })?.id === q[0]); return s[0]; })()"); sw = E(g, f"e.state.doors['{d[0]}'].swing"); g.mouse.click(d[1], d[2], button='right'); g.wait_for_timeout(300); g.mouse.click(*mid(g, '.dial [aria-label="Open the other way"]')); g.wait_for_timeout(100); ok('a door opens the other way', E(g, f"e.state.doors['{d[0]}'].swing") == -sw); settled(g); g.keyboard.press('Meta+z'); settled(g); ok('undo puts the door back', E(g, f"e.state.doors['{d[0]}'].swing") == sw)

        print(' Finding, and what is not built'); g.keyboard.press('/'); g.wait_for_timeout(150); g.keyboard.type('stair'); g.wait_for_timeout(120); r = g.locator('.find-p .hit.no'); ok('an unbuilt tool is found, dashed, and marked Not built', r.count() >= 1 and 'Not built' in r.first.inner_text()); u = E(g, 'JSON.stringify(e.state.stairs)'); r.first.click(); g.wait_for_timeout(100); ok('choosing it changes nothing and says so', 'not built' in g.locator('#say').inner_text() and E(g, 'JSON.stringify(e.state.stairs)') == u)
        g.keyboard.press('/'); g.keyboard.type('curved'); g.keyboard.press('Enter'); ok('a built one is taken with Return', E(g, 'e.tool') == 'arc'); g.keyboard.press('Escape'); g.keyboard.press('Escape'); g.keyboard.press('v')

        print(' Only the drawing'); g.keyboard.press('\\'); g.wait_for_timeout(200); ok('every panel goes', not [1 for q in g.locator('.panel').all() if q.is_visible()]); g.mouse.click(700, 420, button='right'); g.wait_for_timeout(250); ok('the tools at the pointer still come', g.locator('.dial').count() == 1); g.keyboard.press('Escape'); g.mouse.click(*mid(g, '.bead')); g.wait_for_timeout(150); ok('one press brings everything back', g.locator('.dock').is_visible() and not g.locator('.bead').is_visible())
        g.context.close()

    print('\nThe selected thing is never covered'); g = studio(); tot = 0; hit = []
    for w, h in ((1440, 900), (1180, 760), (1024, 680)):
        g.set_viewport_size({'width': w, 'height': h}); g.wait_for_timeout(200)
        for z in (3.2, 7, 13):
            for i in range(8):
                r = g.evaluate("([z, i, w, h]) => { const e = lab.ed, p = e.pieces[(i * 37 + 5) % 290], x = w * (.12 + .1 * i), y = h * (.18 + ((i * 3) % 8) * .085); e.view = { scale: z, ox: x - p.x * z, oy: y - p.y * z }; e.stale = true; e.select({ kind: 'piece', id: p.id }); e.paint(); e.emit('view'); lab.stood(); }", [z, i, w, h]); g.wait_for_timeout(60); r = g.evaluate(COVER); tot += 1
                if r: hit.append((w, z, i, r))
    ok('at three window sizes and three scales', not hit, hit[:4] or f'{tot} places'); g.context.close()

    print('\nThe card: near, clear of the furniture, and still'); g = studio(); g.evaluate("() => { const e = lab.ed, b = e.bounds(); e.view = { scale: 7.2, ox: -(b[0] - 2) * 7.2, oy: -(b[1] - 3) * 7.2 }; e.stale = true; e.paint(); }"); g.wait_for_timeout(500)
    CARD = "(() => { const s = lab.stage.getBoundingClientRect(), r = document.querySelector('.studio .ctx').getBoundingClientRect(), b = lab.ed.selBox(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height, b }; })()"; FAR = "((c) => Math.max(c.b.x - c.x - c.w, c.x - c.b.x - c.b.w, c.b.y - c.y - c.h, c.y - c.b.y - c.b.h))"
    M = g.evaluate("""async () => { const e = lab.ed, L = e.pieces.filter((p) => { const [x, y] = e.px([p.x, p.y]); return x > 90 && x < e.W - 90 && y > 110 && y < e.H - 130; }).sort((a, b) => Math.round(a.y / 8) - Math.round(b.y / 8) || a.x - b.x); let hid = 0, far = 0, turns = 0, was = null; const box = (p) => { const q = e.corners(p).map((c) => e.px(c)), x = Math.min(...q.map((c) => c[0])), y = Math.min(...q.map((c) => c[1])); return { x, y, w: Math.max(...q.map((c) => c[0])) - x, h: Math.max(...q.map((c) => c[1])) - y }; };
      for (const p of L) { e.select({ kind: 'piece', id: p.id }); await new Promise((r) => setTimeout(r, 25)); const c = %s; far = Math.max(far, %s(c)); for (const q of e.pieces) if (q !== p) { const b = box(q); hid += Math.max(0, Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x)) * Math.max(0, Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y)) / (c.w * c.h); } if (was && was !== lab.spot.k) turns++; was = lab.spot.k; } return { n: L.length, hid: 100 * hid / L.length, far, turns }; }""" % (CARD, FAR))
    ok('on every piece in view it is near', M['n'] > 50 and M['far'] <= 66, f"{M['n']} pieces, farthest {M['far']:.0f} px"); ok('it hides little of the furniture', M['hid'] < 12, f"{M['hid']:.1f} % of the card, 23.6 before"); ok('and it mostly keeps its side', M['turns'] < M['n'] * .35, f"{M['turns']} changes")
    g.evaluate("() => { const e = lab.ed, q = e.pieces.filter((p) => { const [x, y] = e.px([p.x, p.y]); return x > 500 && x < 800 && y > 300 && y < 600; })[0]; e.select({ kind: 'piece', id: q.id }); }"); g.wait_for_timeout(200); c0 = g.evaluate(CARD); g.mouse.move(700, 700); [(g.mouse.wheel(6, -3), g.wait_for_timeout(16)) for _ in range(12)]; g.wait_for_timeout(500); c1 = g.evaluate(CARD)
    ok('it travels with the piece when the view moves', abs(c0['b']['x'] - c1['b']['x']) > 20 and abs((c0['x'] - c0['b']['x']) - (c1['x'] - c1['b']['x'])) <= 1.5 and abs((c0['y'] - c0['b']['y']) - (c1['y'] - c1['b']['y'])) <= 1.5, [[round(c1[k] - c0[k]), round(c1['b'][k] - c0['b'][k])] for k in 'xy'])
    g.evaluate("() => { const e = lab.ed, i = e.sel.id; e.select(null); e.select({ kind: 'piece', id: i }); }"); g.wait_for_timeout(200); c2 = g.evaluate(CARD); ok('choosing the same piece again puts it in the same place', abs(c2['x'] - c1['x']) < 2 and abs(c2['y'] - c1['y']) < 2, [c2['x'] - c1['x'], c2['y'] - c1['y']]); g.context.close()

    print('\nInk: black in light mode, white in dark mode, on glass with no tint'); g = studio()
    INKS = """() => { const bad = [], dark = lab.dark, want = (e) => { const on = e.closest(':is(.t, .b, .tx, .way):is([aria-pressed=true], [aria-checked=true], .near)'); return !!on === dark ? 'black' : 'white'; };
      for (const e of document.querySelectorAll('.studio .gl svg, .studio .gl .t > span, .studio .gl .b, .studio .gl .tx, .studio .gl .job b')) { const q = e.closest('button'); if (!e.getBoundingClientRect().width || q?.matches(':disabled, [aria-disabled=true]')) continue;
        const c = getComputedStyle(e).color.match(/[\\d.]+/g).slice(0, 3).map(Number), y = (c[0] + c[1] + c[2]) / 3, is = y < 80 ? 'black' : y > 235 ? 'white' : 'grey ' + y; if (is !== want(e)) bad.push((q || e).getAttribute('aria-label') + ' is ' + is); } return bad; }"""
    BODY = """async ([one, two, B]) => { const read = async (p) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + p)).blob()), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(B.x + 20, B.y + 16, B.width - 40, B.height - 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4 * 3); }; return [await read(one), await read(two)]; }"""
    TURN = "async () => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.canvas.width = c.canvas.height = 1; const paper = () => { c.drawImage(lab.ed.cv, lab.ed.cv.width * .55, lab.ed.cv.height * .62, 1, 1, 0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[0] > 128; }, bad = []; for (const v of [true, false, true, false]) { lab.setDark(v); for (let i = 0; i < 40; i++) { await new Promise((r) => lab.ed.raf ? lab.ed.on('frame', r) : requestAnimationFrame(r)); const white = lab.stage.querySelector('.dock').dataset.ink === 'light'; if (white === paper()) bad.push([v, i]); } } return bad; }"
    r = g.evaluate(TURN); ok('turning dark and back, no frame has ink of the colour of the paper under it', not r, r[:6])
    for name, go in (('light', None), ('dark, switched while open', 'lab.setDark(true)'), ('light again', 'lab.setDark(false)')):
        if go: g.evaluate(go)
        g.keyboard.press('p'); g.wait_for_timeout(500); g.mouse.move(700, 300); g.wait_for_timeout(300); r = g.evaluate(INKS); ok(f'{name}: every icon and word is the right ink, what is chosen is the reverse', not r, r[:5]); g.keyboard.press('Escape'); g.wait_for_timeout(300)
        g.click('[aria-label="View and settings"]'); g.wait_for_timeout(350); r = g.evaluate(INKS); ok(f'{name}: and in the menu, ticked rows too', not r, r[:5]); g.keyboard.press('Escape'); g.wait_for_timeout(300)
        box = g.locator('.studio .dock').bounding_box(); st = g.add_style_tag(content='.studio .gl > * { visibility: hidden !important; }'); g.wait_for_timeout(250); one = base64.b64encode(g.screenshot()).decode(); st.evaluate('(e) => e.remove()')
        st = g.add_style_tag(content='.studio .gl { visibility: hidden !important; } .studio canvas:not(:first-of-type) { visibility: hidden !important; }'); g.wait_for_timeout(250); two = base64.b64encode(g.screenshot()).decode(); st.evaluate('(e) => e.remove()')
        a, c = g.evaluate(BODY, [one, two, box]); ok(f'{name}: the glass does not darken or lighten what is under it', abs(a - c) < 6, f'{c:.1f} without, {a:.1f} with, of 255')
    g.context.close()

    print('\nNo outline round words'); g = studio(); g.evaluate("() => { const e = lab.ed, b = e.bounds(); e.view = { scale: 7.2, ox: -(b[0] - 2) * 7.2, oy: -(b[1] - 3) * 7.2 }; e.stale = true; e.paint(); }"); g.keyboard.press('p'); g.wait_for_timeout(900)
    OUT = "() => [...document.querySelectorAll('.studio .gl :is(.tx, .t > span, h3, b, .now)')].filter((e) => e.getBoundingClientRect().width).map((e) => [e.textContent, e.hasAttribute('data-gap'), getComputedStyle(e).textShadow !== 'none', getComputedStyle(e).getPropertyValue('--casing')])"
    W = g.evaluate(OUT); plain = [w for w in W if not w[1]]; ok('words on plain floor have none', len(plain) > 8 and not any(w[2] for w in plain), f'{len(plain)} of {len(W)}'); cut = [w for w in W if w[1]]; ok('words over a wall have a gap in the colour of the floor, not white', cut and all(w[2] and w[3] not in ('', '#fafaf8', '#ffffff') for w in cut), cut[:3])
    n0 = E(g, 'lab.gaps.reads'); g.wait_for_timeout(1500); ok('and nothing is looked at again while idle', E(g, 'lab.gaps.reads') == n0); g.context.close()

    print('\nAsked for less'); g = studio(reduced_motion='reduce'); ok('less motion: the glass does not grow or press', g.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")); f0 = E(g, 'lab.glass.frames'); g.mouse.move(*mid(g, '.dock .t')); g.wait_for_timeout(500); ok('and it settles in a few frames', E(g, 'lab.glass.frames') - f0 < 8, E(g, 'lab.glass.frames') - f0)
    g.evaluate("lab.set('solid')"); g.wait_for_timeout(250); ok('solid panels: no glass is drawn', all(k == 'solid' for k in g.evaluate("[...document.querySelectorAll('.studio .gl')].map((p) => p.dataset.glass)"))); g.context.close()
    g = b.new_context(viewport={'width': 1440, 'height': 900}, contrast='more').new_page(); g.goto(f'{URL}#studio-before'); g.wait_for_function('window.lab && lab.ready'); g.wait_for_timeout(300); ok('more contrast asked of the system: solid panels with a line round them', g.evaluate("[...document.querySelectorAll('.studio .gl')].every((p) => p.dataset.glass === 'solid')")); g.context.close()
    c = b.new_context(viewport={'width': 1440, 'height': 900}); c.add_init_script("const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : o.call(this, k, ...a); };"); g = c.new_page(); g.goto(f'{URL}#studio-before'); g.wait_for_function('window.lab && lab.ready'); g.wait_for_timeout(400); ok('no WebGL: the plain version stands in', g.evaluate("[...document.querySelectorAll('.studio .gl')].every((p) => p.dataset.glass === 'css')")); c.close()
    print(); ok('no error on the page in all of this', not err, '; '.join(err[:3])); b.close()
print(f'\n{n - len(bad)} of {n} pass' + (': ' + ' | '.join(bad) if bad else '')); sys.exit(bool(bad))
