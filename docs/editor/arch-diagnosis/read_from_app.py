import json, sys, os
from pathlib import Path
sys.argv=[sys.argv[0],'none']; os.environ['OUT']='/private/tmp/claude-501/s/791463077759/scratchpad/diag'; os.environ['PORT']='9701'
here=Path('tests/bench'); sys.path.insert(0,str(here)); src=(here/'bay01.py').read_text().split('\ntry:\n')[0]; __file__=str((here/'bay01.py').resolve()); exec(compile(src,__file__,'exec'))
JS = """async ([host, row]) => {
  const O = await import('/src/openings.js'), Wm = await import('/src/walls.js'); const s = window.__rg.state, w = s.walls[host], F = O.frame(w);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const len = (o) => Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
  const out = { host: { id: host, x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, thick: w.thick, L: F.L }, line: [], arches: [] };
  // every wall on the same line as the host (is the frontage one wall or several pieces?)
  for (const o of Object.values(s.walls)) if (o.id !== host && o.y1 === o.y2 && o.y1 === w.y1) out.line.push({ id: o.id, x1: o.x1, x2: o.x2, thick: o.thick });
  for (const o of Object.values(s.wins).filter((o) => o.row === row).sort((a, b) => a.i - b.i)) {
    const g = O.openingGeom(s, o, 'window'), a = { id: o.id, i: o.i, s0: o.s, s1: o.s + o.width, cut: g.valid, by: [] };
    if (!g.valid) {
      if (o.s < -1e-6 || o.s + o.width > F.L + 1e-6) a.past_end = true;
      for (const q of Object.values(s.walls)) { if (q.id === host) continue; const t = clone(s); delete t.walls[q.id]; const h = O.openingGeom(t, o, 'window');
        if (h && h.valid) { const P = Wm.centerline(q), on = [P[0], P[P.length - 1]].map((p) => ({ along: F.along(p), off: F.off(p) })), c = on.map((e) => e.along);
          a.by.push({ id: q.id, kind: q.kind || 'wall', length_in: Math.round(len(q) * 6), thick_in: q.thick, x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, ends_on_host: on.map((e) => Math.abs(e.off) <= Wm.wallT(w) / 2 + 0.01), centre_along: on.find((e) => Math.abs(e.off) <= Wm.wallT(w) / 2 + 0.01)?.along ?? null }); } }
      // does any single removal fix it? if not, try removing everything that crosses
      if (!a.by.length) a.note = 'no single wall: more than one stands in it';
    }
    out.arches.push(a);
  }
  out.walls = Object.fromEntries(Object.values(s.walls).map(o => [o.id, { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, thick: o.thick, kind: o.kind || 'wall', T: Wm.wallT(o) }])); out.hostT = Wm.wallT(w);
  out.arch = Object.values(s.wins).filter((o) => o.row === row).map((o) => ({ id: o.id, s0: o.s, s1: o.s + o.width, sill: o.sill, head: o.head }));
  return out; }"""
try:
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome',headless=True)
        for f in sys.argv_files if False else ['hotel-piers-after','hotel-nopiers-after','hotel-piers']:
            u=window(b); opened(u, OUT/f'{f}.json'); R={}
            for i in range(len(levels(u))):
                level(u,i); s=u.state(); r=next(r for r in s['rows'].values() if r['id']=='rzn5rx0') if i==0 else None
                if i==0: R['L1']=u.p.evaluate(JS,['w5adrgy','rzn5rx0'])
                else:
                    # Level 2: the openings that come up from Level 1 are made by through.js; read its own cut and the walls on its wall
                    R['L2']=u.read("""(() => { const A = window.__rg.A, s = window.__rg.state; return { up: A.wins.filter(w => w.from && w.id.startsWith('up:rzn5rx0-')).map(w => ({ id: w.id, wall: w.wall, cut: w.valid, s0: w.s0, s1: w.s1 })), walls: Object.fromEntries(Object.values(s.walls).map(o => [o.id, { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, thick: o.thick, kind: o.kind || 'wall' }])) }; })()""")
            level(u,0); (OUT/f'{f}.diag.json').write_text(json.dumps(R,indent=1)); print(f, 'done', flush=True)
        b.close()
finally: srv.terminate()
