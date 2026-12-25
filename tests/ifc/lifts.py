"""Independent check of a lift in an IFC file written by Stroom. Uses no Stroom code: IfcOpenShell reads the file and builds the geometry;
what the lift should be is worked out here from the lift as stored in the project (JSON), the levels, and its kind's published sizes.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/lifts.py FILE.ifc LIFT.json      # {"lift": {...}, "rise": in, "elev": in, "pit": in, "over": in}
Exit 0 only if every check passes. 1 mm is the pass mark for every height and position."""
import json, math, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN, CELL, TOL = 25.4, 152.4, 1.0


def main(path, spec):
    S = json.load(open(spec)); q, elev = S['lift'], S.get('elev', 0) * IN; f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[e.get("message", "")[:120] for e in errs[:2]]}')
    L = f.by_type('IfcTransportElement'); check(len(L) == 1, f'one IfcTransportElement ({len(L)})')
    if not L: return 1
    e = L[0]; check(e.PredefinedType == 'ELEVATOR', f'it is an ELEVATOR ({e.PredefinedType})'); at = ue.get_container(e); check(at is not None and at.is_a('IfcBuildingStorey'), f'it is on a storey ({at and at.Name})')
    p = ue.get_psets(e).get('Pset_TransportElementElevator', {}); check(abs(p.get('ClearWidth', 0) - q['width'] * IN) < TOL and abs(p.get('ClearDepth', 0) - q['depth'] * IN) < TOL, f'car {q["width"]} by {q["depth"]} in, inside ({p.get("ClearWidth")}, {p.get("ClearDepth")} mm)')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True); sh = ifcopenshell.geom.create_shape(gs, e); v = np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0; t = np.array(sh.geometry.faces).reshape(-1, 3)
    # the lift's own axes: into the car, and across it, from the middle of its door
    o = np.array([q['x'] * CELL, -q['y'] * CELL]); u = np.array([math.cos(q['a']), -math.sin(q['a'])]); n = np.array([-u[1], u[0]]); into = (v[:, :2] - o) @ u; across = (v[:, :2] - o) @ n
    # every edge is used once each way: nothing has a hole in it, and it holds more than nothing
    E = {}; w = {tuple(np.round(p, 1)): i for i, p in enumerate(v)}; ids = [w[tuple(np.round(p, 1))] for p in v]
    for a, b, c in t:
        for i, j in ((a, b), (b, c), (c, a)): E[(ids[i], ids[j])] = E.get((ids[i], ids[j]), 0) + 1
    check(all(E.get((j, i), 0) == k for (i, j), k in E.items()), 'every part is closed'); A, B, C = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; vol = np.einsum('ij,ij->i', A, np.cross(B, C)).sum() / 6e9; check(vol > 0.01, f'its faces look outwards ({vol:.3f} m3)')
    if not q.get('drive'):
        check(abs(into.min()) < TOL and abs(into.max() - q['depth'] * IN) < TOL and abs(np.ptp(across) - q['width'] * IN) < TOL, f'the car stands where it is drawn ({into.min():.1f} to {into.max():.1f}, {np.ptp(across):.1f} wide)'); check(abs(v[:, 2].min() - elev) < TOL, 'it stands on its floor')
    else:
        check(into.min() >= -TOL, f'nothing of it comes out of its shaft ({into.min():.1f})'); check(abs(v[:, 2].min() - (elev - S['pit'] * IN)) < TOL, f'its rails stand on the pit floor, {S["pit"]} in down ({v[:, 2].min():.1f} mm)')
        doors = v[(into > 0.4 * IN) & (into < 1.8 * IN)]; hd = q['door'] / 2 * IN; ac = (doors[:, :2] - o) @ n
        check(abs(ac.min() + hd) < TOL and abs(ac.max() - hd) < TOL, f'doors {q["door"]} in clear, about its middle ({ac.min():.1f} to {ac.max():.1f})'); tops = sorted({round(z) for z in doors[:, 2]}); want = sorted({round(elev + z * IN) for h in S['stops'] for z in (h, h + 80)}); check(tops == want, f'a pair of doors at each floor it stops at ({tops}, {want})')
        cap = elev + (S['rise'] + S['over']) * IN; top = v[:, 2].max(); check(top <= cap + TOL if q['drive'] != 'traction' else top > cap, f'top of its parts {top:.0f} mm, shaft ends at {cap:.0f} mm')
    print(f'{"ALL PASS" if not bad else str(len(bad)) + " FAILED"}'); return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
