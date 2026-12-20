"""What the glass costs. Needs the server: python3 tools/serve.py 8797
   ~/.venvs/stroom-e2e/bin/python tests/lab/perf.py"""
import json, platform, subprocess, sys
from playwright.sync_api import sync_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8797'
# A browser hides what a single frame costs: it waits for the screen, and without that limit it drops frames. So each material is drawn K times
# over the same moving drawing until frames take several screens' time. The slope, in ms for one more full set of panels, is its cost.
LOAD = """async () => {
  const s = lab, g = s.glass, tick = () => new Promise((r) => requestAnimationFrame(r)), wait = (ms) => new Promise((r) => setTimeout(r, ms)); const out = {};
  const run = async (n) => { let t = await tick(), x = 0, a = 0; for (let i = 0; i < n; i++) { const v = Math.sin(i / 9) * 60; s.ed.pan(v - x, 0); x = v; await tick(); if (i === 5) t = performance.now(); } a = (performance.now() - t) / (n - 6); s.ed.pan(-x, 0); await wait(200); return a; };
  const area = [...g.panels.values()].reduce((m, p) => m + (p.el.hidden ? 0 : p.el.offsetWidth * p.el.offsetHeight), 0);
  for (const k of ['css', 'displace', 'shader']) { g.use(k); await wait(300); const T = [];
    for (const K of [40, 100]) { const extra = []; const draw = g.sh && g.sh.draw;
      if (k === 'shader') { const src = g.sh.source.bind(g.sh); g.sh.source = (...a) => { for (let i = 0; i < K; i++) src(...a); }; g.sh.draw = (...a) => { for (let i = 0; i < K; i++) { g.sh.stale = true; draw.apply(g.sh, a); } }; }
      else for (const p of g.panels.values()) if (!p.el.hidden) for (let i = 0; i < K; i++) { const c = p.bg.cloneNode(); c.style.zIndex = -2; p.el.prepend(c); extra.push(c); }
      await wait(300); T.push(await run(40)); for (const c of extra) c.remove(); if (k === 'shader') { delete g.sh.source; delete g.sh.draw; } await wait(400); }
    out[k] = { at40: T[0], at100: T[1], each: (T[1] - T[0]) / 60 }; }
  g.use('shader'); return { out, area };
}"""
def run(p, flags, name, **kw):
    b = p.chromium.launch(channel='chrome', args=['--use-angle=metal', '--enable-gpu', *flags], **kw); g = b.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2)
    g.goto(f'http://localhost:{PORT}/lab/index.html#concept-a'); g.wait_for_function('window.lab && lab.home && lab.ed.A'); g.wait_for_timeout(800)
    r = g.evaluate("async () => { const { bench } = await import('/lab/pages/performance.js'); return bench(lab, { frames: 240 }); }")
    r['load'] = g.evaluate(LOAD) if not flags else None
    r['browser'] = b.version; r['gpu'] = g.evaluate("() => { const x = document.createElement('canvas').getContext('webgl2'), e = x.getExtension('WEBGL_debug_renderer_info'); return x.getParameter(e.UNMASKED_RENDERER_WEBGL); }"); b.close()
    print(f"\n{name}  Chrome {r['browser']}  {r['gpu']}\n{r['scene']['walls']} walls, {r['scene']['pieces']} pieces, {r['size']}, plan {r['plate']:.1f} ms, solve {r['solve']:.0f} ms, idle frames {r['idle']}")
    for k, v in r['out'].items(): print(f"  {k:9} frame {v['frame']:6.2f}  p95 {v['p95']:6.2f}  script {v['cpu']:5.2f}  gpu {'' if v['gpu'] is None else format(v['gpu'], '.2f')}  ({v['used']})")
    if r['load']:
        print(f"  one full set of panels, {r['load']['area']:.0f} px2 of glass:")
        for k, v in r['load']['out'].items(): print(f"  {k:9} {v['each']:5.2f} ms each   (40 sets: {v['at40']:.0f} ms a frame, 100 sets: {v['at100']:.0f} ms)")
    return r
with sync_playwright() as p:
    print(platform.mac_ver()[0], subprocess.run(['sysctl', '-n', 'machdep.cpu.brand_string'], capture_output=True, text=True).stdout.strip())
    out = run(p, [], 'Normal, 60 Hz')
    json.dump(out, open('docs/design-lab/perf.json', 'w'), indent=1)
