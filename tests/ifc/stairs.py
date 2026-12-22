"""Independent check of a stair in an IFC file written by Stroom. Uses no Stroom code: IfcOpenShell reads the file and builds the
geometry; what the stair should be is worked out here from the stair as stored in the project (JSON) and the level's height alone.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/stairs.py FILE.ifc STAIR.json      # STAIR.json: {"stair": {...}, "rise": inches, "elev": inches}
Exit 0 only if every check passes. 1 mm is the pass mark for every height and position."""
import json, math, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN, CELL, TOL = 25.4, 152.4, 1.0


def expect(st, rise):
    """the stair a person works out: as few equal risers as the limit allows; each run keeps its drawn count, the last takes the rest"""
    N = max(2, math.ceil(rise / (st.get('riser') or 7.75) - 1e-9)); R = rise / N
    c = [max(2, round(r['n'])) for r in st['runs']]
    while len(c) > 1 and 2 * len(c) > N: c.pop()
    rest = N - sum(c[:-1]); k = len(c) - 2
    while rest < 2 and k >= 0: give = min(c[k] - 2, 2 - rest); c[k] -= give; rest += give; k -= 1
    c[-1] = rest; U = (math.cos(st['a']), math.sin(st['a'])); V = (-U[1], U[0]); T = st['tread'] / 6; out, done = [], 0
    for r, n in zip(st['runs'], c):
        s = (st['x'] + U[0] * r['a'] + V[0] * r['b'], st['y'] + U[1] * r['a'] + V[1] * r['b']); w = (U[0] * math.cos(r['d']) + V[0] * math.sin(r['d']), U[1] * math.cos(r['d']) + V[1] * math.sin(r['d']))
        out.append(dict(n=n, s=s, w=w, L=(n - 1) * T, h0=done * R)); done += n
    return N, R, out


def main(path, spec):
    S = json.load(open(spec)); st, rise, elev = S['stair'], S['rise'], S.get('elev', 0); N, R, runs = expect(st, rise); f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[e.get("message", "")[:120] for e in errs[:2]]}')
    stairs = f.by_type('IfcStair'); check(len(stairs) == 1, f'one IfcStair ({len(stairs)})')
    if not stairs: return 1
    parts = ue.get_decomposition(stairs[0]); fl = sorted([p for p in parts if p.is_a('IfcStairFlight')], key=lambda p: p.Name)
    lands = sorted([p for p in parts if p.is_a('IfcSlab') and p.PredefinedType == 'LANDING'], key=lambda p: p.Name); rails = [p for p in parts if p.is_a('IfcRailing')]
    want_rails = int(bool(st.get('rail', {}).get('l'))) + int(bool(st.get('rail', {}).get('r')))
    check(len(fl) == len(runs), f'{len(runs)} flights ({len(fl)})'); check(len(lands) == len(runs) - 1, f'{len(runs) - 1} landings ({len(lands)})'); check(len(rails) == want_rails, f'{want_rails} railings ({len(rails)})')
    cont = ue.get_container(stairs[0]); check(cont is not None and cont.is_a('IfcBuildingStorey'), f'the stair is on a storey ({cont and cont.Name})')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True)
    def verts(e): sh = ifcopenshell.geom.create_shape(gs, e); return np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0
    for p, r in zip(fl, runs):
        check(p.NumberOfRisers == r['n'] and p.NumberOfTreads == r['n'] - 1, f'{p.Name}: {r["n"]} risers, {r["n"] - 1} treads (file {p.NumberOfRisers}, {p.NumberOfTreads})')
        check(abs(p.RiserHeight - R * IN) < TOL and abs(p.TreadLength - st['tread'] * IN) < TOL, f'{p.Name}: riser {R * IN:.1f} mm, tread {st["tread"] * IN:.1f} mm (file {p.RiserHeight:.1f}, {p.TreadLength:.1f})')
        v = verts(p); top = elev * IN + (r['h0'] + (r['n'] - 1) * R) * IN; s = np.array([r['s'][0] * CELL, -r['s'][1] * CELL]); w = np.array([r['w'][0], -r['w'][1]]); n = np.array([-w[1], w[0]])
        along = (v[:, :2] - s) @ w; across = (v[:, :2] - s) @ n
        check(abs(v[:, 2].max() - top) < TOL, f'{p.Name}: top tread at {top:.1f} mm (built {v[:, 2].max():.1f})')
        check(abs(along.min()) < TOL and abs(along.max() - r['L'] * CELL) < TOL, f'{p.Name}: runs {r["L"] * CELL:.1f} mm from its first riser (built {along.min():.1f} to {along.max():.1f})')
        check(abs(across.max() - across.min() - st['width'] * IN) < TOL and abs(across.max() + across.min()) < TOL, f'{p.Name}: {st["width"] * IN:.1f} mm wide about its line (built {across.min():.1f} to {across.max():.1f})')
        check(v[:, 2].min() >= elev * IN + r['h0'] * IN - TOL, f'{p.Name}: nothing below its own floor ({v[:, 2].min():.1f} >= {(elev + r["h0"]) * IN:.1f})')
        # the first riser: the side view has a vertical edge R tall at the start, the treads step by R every T
        at0 = v[np.abs(along) < TOL]; check(abs(at0[:, 2].max() - (elev + r['h0'] + R) * IN) < TOL, f'{p.Name}: first riser {R * IN:.1f} mm tall (built to {at0[:, 2].max():.1f})')
    for i, p in enumerate(lands):
        v = verts(p); top = (elev + runs[i]['h0'] + runs[i]['n'] * R) * IN; e = np.array([(runs[i]['s'][0] + runs[i]['w'][0] * runs[i]['L']) * CELL, -(runs[i]['s'][1] + runs[i]['w'][1] * runs[i]['L']) * CELL]); w = np.array([runs[i]['w'][0], -runs[i]['w'][1]])
        check(abs(v[:, 2].max() - top) < TOL, f'{p.Name}: at {top:.1f} mm (built {v[:, 2].max():.1f})'); check(abs(((v[:, :2] - e) @ w).min()) < TOL, f'{p.Name}: starts where flight {i + 1} ends')
    for p in rails:
        v = verts(p); last = runs[-1]; top = (elev + last['h0'] + last['n'] * R + st['rail']['h'] + 0.75) * IN; low = (elev + R) * IN
        check(abs(v[:, 2].max() - top) < TOL and abs(v[:, 2].min() - low) < TOL, f'{p.Name}: from the first nosing {low:.1f} mm to {top:.1f} mm (built {v[:, 2].min():.1f} to {v[:, 2].max():.1f})')
    def mat(e): m = ue.get_material(e); return m.Name.lower() if m else None
    check(all(mat(p) == st.get('mat', 'concrete') for p in fl + lands), f'flights and landings of {st.get("mat")} ({[mat(p) for p in fl + lands]})')
    check(all(mat(p) == st['rail'].get('mat', 'steel') for p in rails), f'railings of {st["rail"].get("mat")} ({[mat(p) for p in rails]})')
    ps = ue.get_psets(stairs[0]).get('Pset_StairCommon', {}); check(ps.get('NumberOfRiser') == N, f'Pset_StairCommon: {N} risers ({ps.get("NumberOfRiser")})')
    print(f'{len(bad)} of the checks failed' if bad else 'all checks pass'); return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
