"""Independent check of a garage door in an IFC file written by Stroom. Uses no Stroom code: IfcOpenShell reads the file and builds the
geometry; what the door should be is worked out here from the door and its wall as stored in the project (JSON).

  ~/.venvs/stroom-ifc/bin/python tests/ifc/garage.py FILE.ifc DOOR.json      # {"door": {...}, "wall": {...}, "elev": in, "over": in, "side": in}
Exit 0 only if every check passes. 1 mm is the pass mark for every height and position."""
import json, math, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN, CELL, TOL = 25.4, 152.4, 1.0


def main(path, spec):
    S = json.load(open(spec)); d, x, elev = S['door'], S['wall'], S.get('elev', 0) * IN; f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[e.get("message", "")[:120] for e in errs[:2]]}')
    D = f.by_type('IfcDoor'); check(len(D) == 1, f'one IfcDoor ({len(D)})')
    if not D: return 1
    e = D[0]; want = {'rollup': ('ROLLINGUP', None), 'sectional': ('USERDEFINED', 'SECTIONAL_OVERHEAD'), 'swingup': ('USERDEFINED', 'SWING_UP'), 'slider': (e.OperationType if str(e.OperationType) in ('SLIDING_TO_LEFT', 'SLIDING_TO_RIGHT') else 'SLIDING', None)}[d['up']]
    check((e.OperationType, e.UserDefinedOperationType) == want, f'it opens as {want} ({e.OperationType}, {e.UserDefinedOperationType})')
    W, H = d['width'] * CELL, d['head'] * IN; check(abs(e.OverallWidth - W) < TOL and abs(e.OverallHeight - H) < TOL, f'{W:.0f} by {H:.0f} mm ({e.OverallWidth:.0f}, {e.OverallHeight:.0f})')
    op = [r.RelatingOpeningElement for r in e.FillsVoids]; host = op[0].VoidsElements[0].RelatingBuildingElement if op else None; check(host is not None and host.Tag == d['wall'], f'it fills an opening in its wall ({host and host.Tag})')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True)
    def verts(q): sh = ifcopenshell.geom.create_shape(gs, q); return np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0
    a, b = np.array([x['x1'], -x['y1']]) * CELL, np.array([x['x2'], -x['y2']]) * CELL; t = (b - a) / np.linalg.norm(b - a); n = np.array([-t[1], t[0]]) * -1; T = x['thick'] * IN / 2
    v = verts(e); along = (v[:, :2] - a) @ t - d['s'] * CELL; off = (v[:, :2] - a) @ n * d['swing'] * S.get('hand', 1)
    check(abs(v[:, 2].min() - elev) < TOL, f'it stands on its floor ({v[:, 2].min():.1f})'); check(v[:, 2].max() <= elev + H + S['over'] * IN + TOL, f'it stays inside the room it needs over it ({v[:, 2].max() - elev - H:.1f} of {S["over"] * IN:.1f} mm)')
    run = [S.get('run', 0) * IN * (d['up'] == 'slider' and d['hinge'] == h) for h in (0, 1)]      # a side-sliding door has its track along the wall on the side it goes to
    check(along.min() >= -S['side'] * IN - run[0] - TOL and along.max() <= W + S['side'] * IN + run[1] + TOL and along.min() <= TOL and along.max() >= W - TOL, f'it covers its opening and stays inside the room beside it ({along.min():.1f} to {along.max():.1f})')
    check(off.min() >= T - TOL, f'it is on the garage side of its wall ({off.min():.1f}, the face is at {T:.1f})')
    o = verts(op[0]); check(abs(np.ptp((o[:, :2] - a) @ t) - W) < TOL and abs(np.ptp(o[:, 2]) - H) < TOL, 'the hole in the wall is as wide and as high as the door')
    print(f'{"ALL PASS" if not bad else str(len(bad)) + " FAILED"}'); return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
