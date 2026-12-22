"""Independent check of bent stairs in an IFC file written by Stroom. Uses no Stroom code: IfcOpenShell reads the file and builds
the geometry; what each stair should be is worked out here from the stairs as stored in the project (JSON) with its own arc maths.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/curved.py FILE.ifc SPEC.json
  SPEC.json: {"stairs": [{"stair": {...}, "rise": inches, "elev": inches}, ...]}

Checked for every stair, to 1 mm (angles to 0.05°): the schema; one IfcStair per stair; one IfcStairFlight per run with its risers
and treads, CURVED for a bent run; the top of each flight; for a bent run, that every point of it lies between the inside and the
outside of its arc (its walking line radius less and more half the width) and that it turns as far as its treads take it round;
how many landings there are (none where a run carries straight on); a beam as an IfcMember, glass as an IfcPlate of glass; the
railings' kind and how high their tops reach; the materials; that IfcOpenShell can build every part.
Exit 0 only if every check passes."""
import json, math, sys
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
import ifcopenshell.util.element as ue

IN, CELL, TOL, POLE = 25.4, 152.4, 1.0, 2 / 6


def runs_of(st, rise):
    """as few equal risers as the limit allows; each run keeps its drawn count, the last takes the rest; each run's frame in plan cells"""
    N = max(2, math.ceil(rise / (st.get('riser') or 7.75) - 1e-9)); R = rise / N
    c = [max(2, round(r['n'])) for r in st['runs']]
    while len(c) > 1 and 2 * len(c) > N: c.pop()
    rest = N - sum(c[:-1]); k = len(c) - 2
    while rest < 2 and k >= 0: give = min(c[k] - 2, 2 - rest); c[k] -= give; rest += give; k -= 1
    c[-1] = rest; U = (math.cos(st['a']), math.sin(st['a'])); V = (-U[1], U[0]); T = st['tread'] / 6; out, done = [], 0
    for r, n in zip(st['runs'], c):
        s = np.array([st['x'] + U[0] * r['a'] + V[0] * r['b'], st['y'] + U[1] * r['a'] + V[1] * r['b']])
        w = np.array([U[0] * math.cos(r['d']) + V[0] * math.sin(r['d']), U[1] * math.cos(r['d']) + V[1] * math.sin(r['d'])]); v = np.array([-w[1], w[0]])
        cv = r.get('c', 0) or 0; L = (n - 1) * T; ang = cv * L
        if cv: O = s + v / cv; e = O + rot(s - O, ang)
        else: O = None; e = s + w * L
        out.append(dict(n=n, s=s, w=w, c=cv, L=L, O=O, e=e, we=rot(w, ang), h0=done * R)); done += n
    for a, b in zip(out, out[1:]):      # carrying straight on, one tread further: no landing between
        a['join'] = float(a['we'] @ b['w']) > 0.9999 and np.linalg.norm(b['s'] - (a['e'] + a['we'] * T)) < 0.02
    out[-1]['join'] = False
    return N, R, out


def rot(u, a): return np.array([u[0] * math.cos(a) - u[1] * math.sin(a), u[0] * math.sin(a) + u[1] * math.cos(a)])


def main(path, spec):
    S = json.load(open(spec)); f = ifcopenshell.open(path); bad = []
    def check(ok, what): print(('PASS ' if ok else 'FAIL ') + what); ok or bad.append(what)
    log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log); errs = [e for e in log.statements if e.get('level', 'error') == 'error']
    check(not errs, f'schema: {len(errs)} errors {[e.get("message", "")[:120] for e in errs[:2]]}')
    gs = ifcopenshell.geom.settings(); gs.set('use-world-coords', True)
    def verts(e): sh = ifcopenshell.geom.create_shape(gs, e); return np.array(sh.geometry.verts).reshape(-1, 3) * 1000.0
    def mat(e): m = ue.get_material(e); return m.Name.lower() if m else None
    for one in S['stairs']:
        st, rise, elev = one['stair'], one['rise'], one.get('elev', 0); N, R, runs = runs_of(st, rise); sid = st['id']
        hs = [x for x in f.by_type('IfcStair') if x.Tag == sid]; check(len(hs) == 1, f'{sid}: one IfcStair ({len(hs)})')
        if not hs: continue
        parts = ue.get_decomposition(hs[0]); fl = sorted([p for p in parts if p.is_a('IfcStairFlight')], key=lambda p: p.Name)
        lands = [p for p in parts if p.is_a('IfcSlab') and p.PredefinedType == 'LANDING']; rails = [p for p in parts if p.is_a('IfcRailing')]
        beams = [p for p in parts if p.is_a('IfcMember')]; plates = [p for p in parts if p.is_a('IfcPlate')]
        check(len(fl) == len(runs), f'{sid}: {len(runs)} flights ({len(fl)})')
        want_l = sum(1 for r in runs[:-1] if not r['join']); check(len(lands) == want_l, f'{sid}: {want_l} landings, none where a run carries straight on ({len(lands)})')
        for p in parts:
            try: verts(p); okb = True
            except Exception as e: okb = False
            check(okb, f'{sid}: IfcOpenShell builds {p.is_a()} "{p.Name}"')
        hw = st['width'] / 12; T = st['tread'] / 6
        for p, r in zip(fl, runs):
            treads = r['n'] - 1 + (1 if r['join'] else 0)
            check(p.NumberOfRisers == r['n'] and p.NumberOfTreads == treads and p.PredefinedType == ('CURVED' if r['c'] else 'STRAIGHT'), f'{sid} {p.Name}: {r["n"]} risers, {treads} treads, {"CURVED" if r["c"] else "STRAIGHT"} (file {p.NumberOfRisers}, {p.NumberOfTreads}, {p.PredefinedType})')
            v = verts(p); top = (elev + r['h0'] + (r['n'] if r['join'] else r['n'] - 1) * R) * IN
            check(abs(v[:, 2].max() - top) < TOL, f'{sid} {p.Name}: top tread at {top:.1f} mm (built {v[:, 2].max():.1f})')
            if r['c']:
                if r['join']:     # the tread that carries straight on belongs to this flight: one tread beyond the arc's end, straight ahead
                    P0 = np.stack([v[:, 0] / CELL, -v[:, 1] / CELL], 1); al = (P0 - r['e']) @ r['we']; ac = (P0 - r['e']) @ np.array([-r['we'][1], r['we'][0]])
                    beyond = al > 1e-6
                    check(np.all(al[beyond] < T + 1e-5) and np.all(np.abs(ac[beyond]) < hw + 1e-5), f'{sid} {p.Name}: its last tread carries straight on, {st["tread"]} in deep and {st["width"]} in wide (built {al[beyond].max() * 6 if beyond.any() else 0:.3f} in, {np.abs(ac[beyond]).max() * 12 if beyond.any() else 0:.3f} in)')
                    v = v[~beyond]
                rr = 1 / abs(r['c']); O = np.array([r['O'][0] * CELL, -r['O'][1] * CELL]); d = np.linalg.norm(v[:, :2] - O, axis=1)
                lo, hi = max(rr - hw, POLE) * CELL, (rr + hw) * CELL
                check(d.min() > lo - TOL and d.max() < hi + TOL and abs(d.max() - hi) < TOL, f'{sid} {p.Name}: between {lo:.1f} and {hi:.1f} mm from its centre (built {d.min():.1f} to {d.max():.1f})')
                P = np.stack([v[:, 0] / CELL, -v[:, 1] / CELL], 1); ang = np.arctan2(P[:, 1] - r['O'][1], P[:, 0] - r['O'][0]); a0 = math.atan2(r['s'][1] - r['O'][1], r['s'][0] - r['O'][0])
                rel = np.mod((ang - a0) * np.sign(r['c']) + 1e-6, 2 * math.pi) - 1e-6      # in plan (y down) a bend c > 0 turns the way atan2 grows
                span = math.degrees(rel.max()); want = math.degrees(abs(r['c']) * r['L'])
                check(abs(span - want) < 0.05, f'{sid} {p.Name}: turns {want:.2f}° round its centre (built {span:.2f}°)')
        kind = st.get('rail', {}).get('kind', 'posts'); want_r = int(bool(st['rail'].get('l'))) + int(bool(st['rail'].get('r')))
        check(len(rails) == want_r, f'{sid}: {want_r} railings ({len(rails)})')
        typ = {'posts': 'HANDRAIL', 'glass': 'GUARDRAIL', 'solid': 'BALUSTRADE', 'slats': 'BALUSTRADE'}[kind]
        cap = {'posts': 0.75, 'glass': 1, 'solid': 1, 'slats': 0.75}[kind]; top = (elev + rise + st['rail']['h'] + cap) * IN
        for p in rails:
            v = verts(p); check(p.PredefinedType == typ and abs(v[:, 2].max() - top) < TOL, f'{sid} {p.Name}: {typ}, its top {top:.1f} mm (file {p.PredefinedType}, built {v[:, 2].max():.1f})')
        if kind == 'glass':
            check(len(plates) == want_r and all(mat(p) == 'glass' for p in plates), f'{sid}: glass panels as {want_r} IfcPlate of glass ({[(p.Name, mat(p)) for p in plates]})')
            for p in plates: v = verts(p); check(abs(v[:, 2].max() - (elev + rise + st['rail']['h'] - 2) * IN) < TOL, f'{sid} {p.Name}: up to 2 in under the handrail')
        body = st.get('body', 'blocks')
        check((len(beams) == 1 and beams[0].PredefinedType == 'STRINGER') if body == 'beam' else not beams, f'{sid}: {"a beam (IfcMember, STRINGER)" if body == "beam" else "no beam"} ({[b.PredefinedType for b in beams]})')
        m = st.get('mat', 'concrete'); check(all(mat(p) == m for p in fl + lands + ([p for p in rails] if kind == 'solid' else [])), f'{sid}: flights, landings{" and solid sides" if kind == "solid" else ""} of {m} ({sorted(set(mat(p) for p in fl + lands))})')
        if kind != 'solid': check(all(mat(p) == st['rail'].get('mat', 'steel') for p in rails), f'{sid}: railings of {st["rail"].get("mat", "steel")} ({[mat(p) for p in rails]})')
    print('all checks pass' if not bad else f'{len(bad)} checks fail'); return 0 if not bad else 1


if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
