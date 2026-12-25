"""Independent check of an escalator in an IFC file written by Stroom. Uses no Stroom code: IfcOpenShell reads the file and builds the
geometry; where it should start, end and climb to is worked out here from its place in the project (JSON) and its maker's published sizes.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/escalator.py FILE.ifc ESC.json      # {"esc": {...}, "rise": in, "elev": in}
Exit 0 only if every check passes. 1 mm is the pass mark for every height, 2 mm for lengths."""
import json, math, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN, CELL = 25.4, 152.4
TRUSS = {24: 1130, 32: 1330, 40: 1530}      # TK Elevator planning guide, page 10 (mm); lower end 2210, upper end 2490, truss depth 1050


def main(path, spec):
    S = json.load(open(spec)); q, elev, rise = S['esc'], S.get('elev', 0) * IN, S['rise'] * IN; f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[e.get("message", "")[:120] for e in errs[:2]]}')
    L = f.by_type('IfcTransportElement'); check(len(L) == 1, f'one IfcTransportElement ({len(L)})')
    if not L: return 1
    e = L[0]; check(e.PredefinedType == 'ESCALATOR', f'it is an ESCALATOR ({e.PredefinedType})'); at = ue.get_container(e); check(at is not None and at.is_a('IfcBuildingStorey'), f'it is on a storey ({at and at.Name})')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True); sh = ifcopenshell.geom.create_shape(gs, e); v = np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0; t = np.array(sh.geometry.faces).reshape(-1, 3)
    o = np.array([q['x'] * CELL, -q['y'] * CELL]); u = np.array([math.cos(q['a']), -math.sin(q['a'])]); n = np.array([-u[1], u[0]]); along = (v[:, :2] - o) @ u; across = (v[:, :2] - o) @ n
    H = 2210 + 2490 + rise / math.tan(math.radians(q['angle']))
    check(abs(along.min()) < 2 and abs(along.max() - H) < 2, f'from its lower end to its upper end {H:.0f} mm ({along.min():.1f} to {along.max():.1f})'); W = TRUSS[q['width']]; check(abs(across.min() + W / 2) < 2 and abs(across.max() - W / 2) < 2, f'{W} mm wide about its middle ({across.min():.1f} to {across.max():.1f})')
    check(abs(v[:, 2].min() - (elev - 1050)) < 2, f'its truss reaches 1050 mm under the lower floor ({v[:, 2].min() - elev:.1f})')
    up = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); flat = up[:, 2] > 0.999 * np.linalg.norm(up, axis=1); z = v[t[flat][:, 0]][:, 2]; a = along[t[flat]]
    check(any(abs(h - elev) < 1 for h in z[a.min(axis=1) < 5]), 'people step on level with the lower floor'); check(any(abs(h - elev - rise) < 1 for h in z[a.max(axis=1) > H - 5]), 'and off level with the upper floor')
    E = {}; w = {tuple(np.round(p, 1)): i for i, p in enumerate(v)}; ids = [w[tuple(np.round(p, 1))] for p in v]
    for x, y, k in t:
        for i, j in ((x, y), (y, k), (k, x)): E[(ids[i], ids[j])] = E.get((ids[i], ids[j]), 0) + 1
    check(all(E.get((j, i), 0) == k for (i, j), k in E.items()), 'every part is closed'); vol = np.einsum('ij,ij->i', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum() / 6e9; check(vol > 0.5, f'its faces look outwards ({vol:.2f} m3)')
    print(f'{"ALL PASS" if not bad else str(len(bad)) + " FAILED"}'); return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
