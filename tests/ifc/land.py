"""Independent check of a yard in an IFC file written by Stroom: railings made of real parts, steps, a fence, land that is not flat. Uses no Stroom code: IfcOpenShell reads
the file and builds the geometry; what is expected is worked out here from what was drawn.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/land.py FILE.ifc WANT.json
WANT: {"rails": {"id": {"kind", "height": in, "len": in}}, "steps": how many, "ground": in (flat, below the floor), "fence": {"len": in, "tall": in}, "land": true}
Exit 0 only if every check passes."""
import json, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN = 25.4


def main(path, spec):
    S = json.load(open(spec)); f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[str(e.get("message", ""))[:140] for e in errs[:2]]}')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True)
    def tris(q): sh = ifcopenshell.geom.create_shape(gs, q); return np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0, np.array(sh.geometry.faces).reshape(-1, 3)
    def volume(q): v, t = tris(q); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; return float(np.sum(np.einsum('ij,ij->i', a, np.cross(b, c)))) / 6
    def mat(q): m = ue.get_material(q); return getattr(m, 'Name', None)
    rails = {r.Tag: r for r in f.by_type('IfcRailing') if r.ObjectType != 'FENCE'}
    for i, w in S['rails'].items():
        r = rails.get(i); check(r is not None, f'{i}: the railing is there'); 
        if r is None: continue
        v, t = tris(r); hi, lo = v[:, 2].max(), v[:, 2].min(); check(abs(hi - lo - w['height'] * IN) < 2, f'{i}: {w["height"]} in high ({(hi - lo) / IN:.1f})')
        full = w['height'] * IN * w['len'] * IN * w['thick'] * IN; vol = volume(r); check(0 < vol < full * 0.6, f'{i}: open, not a solid panel: {vol / full * 100:.0f}% of one'); check(mat(r) == 'Steel', f'{i}: steel ({mat(r)})')
        g = [p for p in f.by_type('IfcPlate') if p.Tag == f'{i}:glass']; check(bool(g) == (w['kind'] == 'glass'), f'{i}: glass where it is of glass'); 
        if g: check(mat(g[0]) == 'Glass' and volume(g[0]) > 0, f'{i}: its panes are solids of glass')
    st = f.by_type('IfcStair'); tags = {s.Tag for s in st}; check(len(tags) == S['steps'], f'{S["steps"]} flights of steps ({len(tags)})')
    for tag in tags:
        L = [s for s in st if s.Tag == tag]; v = np.vstack([tris(s)[0] for s in L]); check(-7.1 * IN < v[:, 2].max() < 1, f'{tag}: it starts at the floor, or a riser under it where there is no landing ({v[:, 2].max():.1f} mm)'); check(all(volume(s) > 0 for s in L), f'{tag}: solid')
        check(v[:, 2].min() < S['ground'] * IN * -1 + 1, f'{tag}: it reaches the ground ({v[:, 2].min() / IN:.1f} in)')
    F = [r for r in f.by_type('IfcRailing') if r.ObjectType == 'FENCE']; check(len(F) == 1, f'one fence ({len(F)})')
    if F:
        q = ue.get_psets(F[0]).get('Qto_RailingBaseQuantities', {}); check(abs(q.get('Length', 0) - S['fence']['len'] * IN) < 2, f'the fence is {S["fence"]["len"] / 12:.0f} ft long ({q.get("Length", 0) / IN / 12:.1f})'); check(volume(F[0]) > 0, 'made of solids'); check(mat(F[0]) == 'Paint', f'painted ({mat(F[0])})')
    T = [g for g in f.by_type('IfcGeographicElement') if g.PredefinedType == 'TERRAIN']; check(bool(T) == S['land'], f'the land itself ({len(T)})')
    for g in T: v, t = tris(g); check(volume(g) > 0, f'the land is a closed solid, {volume(g) / 1e9:.0f} m3'); check(np.ptp(v[:, 2]) > 300, f'it is not flat: {np.ptp(v[:, 2]) / IN:.0f} in from its lowest to its highest'); check(mat(g) == 'Earth', f'of earth ({mat(g)})')
    print(f'{len(bad)} failed'); return 1 if bad else 0


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
