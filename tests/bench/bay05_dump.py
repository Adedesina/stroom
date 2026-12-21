# BAY-05: read what stands along a row's wall on every level, from a copy, without changing it. Usage: OUT=dir PORT=n bay05_dump.py FILE ROWSIZE
import json, os, sys
from pathlib import Path
F, N = Path(sys.argv[1]), int(sys.argv[2]); sys.argv = [sys.argv[0], 'none']
here = Path(__file__).resolve().parent; src = (here / 'bay01.py').read_text().split('\ntry:\n')[0]; __file__ = str(here / 'bay01.py'); exec(compile(src, __file__, 'exec'))
JS = """async ([n, rowId]) => {
  const O = await import('/src/openings.js'), Wm = await import('/src/walls.js'), R = window.__rg, s = R.state, st = R.stack, lv = st.levels[st.cur];
  const rows = s.rows || {}, row = rowId ? rows[rowId] : Object.values(rows).find((r) => Object.values(s.wins).filter((w) => w.row === r.id).length === n);
  const walls = Object.fromEntries(Object.values(s.walls).map((o) => [o.id, { P: Wm.centerline(o), T: Wm.wallT(o), kind: o.kind || null, curved: !!(o.bulge || o.via), thick: o.thick }]));
  const ops = [...Object.values(s.wins).map((o) => ({ id: o.id, door: false, wall: o.wall, s: o.s, width: o.width, sill: o.sill ?? 0, head: o.head, row: o.row || null })), ...Object.values(s.doors).map((o) => ({ id: o.id, door: true, wall: o.wall, s: o.s, width: o.width, sill: 0, head: o.height ?? 80, row: null, inside: o.inside || null }))];
  const eng = Object.fromEntries(Object.keys(s.walls).map((id) => [id, { bays: O.bays(s, id), standing: O.standing(s, id) }]));
  const cut = Object.fromEntries((R.A.wins || []).filter((w) => !w.virtual).map((w) => [w.id, w.valid]));
  return { elev: lv.elev, lv: Object.fromEntries(Object.entries(lv).filter(([k, v]) => typeof v !== 'object')), height: R.project.compartments?.[R.project.levelOrder?.[st.cur]]?.height ?? null, cells_in: 6, walls, ops, eng, cut, row: row ? { ...row } : null, rowWins: row ? Object.values(s.wins).filter((w) => w.row === row.id).sort((a, b) => a.s - b.s).map((w) => ({ id: w.id, s: w.s, width: w.width, sill: w.sill ?? 0, head: w.head, wall: w.wall })) : null };
}"""
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True); u = window(b); opened(u, F); out = []; rid = None
        for i in range(len(levels(u))):
            level(u, i); d = u.p.evaluate(JS, [N, rid]);
            if i == 0: rid = d['row']['id']
            out.append(d)
        level(u, 0); (OUT / (F.stem + '.levels.json')).write_text(json.dumps(out)); print(F.stem, 'levels', len(out), 'row', rid, 'n', len(out[0]['rowWins']), flush=True); b.close()
finally: srv.terminate()
