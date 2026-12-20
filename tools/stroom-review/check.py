#!/usr/bin/env python3
"""Stroom's acceptance check for wall joins and doors. Trusted: baked into the image at /review, outside the source it judges (/src).

The source's engine runs in a Node process of its own that may only read its work folder. Its answer is never believed: this file works out from the
drawing alone what must be solid and what must be open, and measures the engine's outlines with section lines (plain Python, nothing to install).

Last line and exit code:
  STROOM_PASS       0   everything ran and everything is right
  STROOM_JOIN_FAIL  1   a join defect (wall missing, or held twice, where walls overlap), seen again in a second run; every control was right
  STROOM_FAIL       2   anything else that is wrong with the result: a door that is not clear, a broken control, a changed drawing
  STROOM_ERROR      3   not judged: something is missing, not shut in, timed out, or the check does not trust itself"""
import hashlib, json, math, os, random, secrets, shutil, socket, subprocess, sys, tempfile
from pathlib import Path

REVIEW = Path(__file__).resolve().parent
LIMIT = 120             # seconds for one run of the engine
CELL = 152.4            # mm in one cell of the drawing (6 in)
TOL = 1.0               # mm
UID = 65534
VENDOR = {              # sha256 of the libraries the engine uses: they are not part of what may change
    'clipper2.js': 'aeb03f2152c63f9a4ce2a8138e7508ef79e29d72887428d06f46bdd555746c83',
    'suncalc.js': '5bfe4127cb91b7436295135d491e2d8abeccacbc8c4d450fb30771183b1e24d2'}


class NotJudged(Exception): pass


# ---------- what the drawing says ----------
def thick(w): return (w.get('thick') or 4.5) / 6
def frame(w): L = math.hypot(w['x2'] - w['x1'], w['y2'] - w['y1']); return (w['x1'], w['y1']), ((w['x2'] - w['x1']) / L, (w['y2'] - w['y1']) / L), L


def turn(case, rnd):
    """the same drawing somewhere else: turned by quarters, mirrored, moved. Answers learnt by heart are then wrong"""
    k, m, dx, dy = rnd.randrange(4), rnd.choice((1, -1)), rnd.randrange(-40, 41), rnd.randrange(-40, 41)
    def lin(x, y):
        x *= m
        for _ in range(k): x, y = -y, x
        return x, y
    c = json.loads(json.dumps(case))
    for w in c['walls']:
        for a, b in (('x1', 'y1'), ('x2', 'y2')): x, y = lin(w[a], w[b]); w[a], w[b] = round(x + dx, 6), round(y + dy, 6)
    if 'move' in c: c['move']['dx'], c['move']['dy'] = lin(c['move']['dx'], c['move']['dy'])
    return c


# ---------- measuring ----------
def inside(rings, o, u, L):
    """the stretches (cells from o) of the line o + t*u, 0..L, that lie inside the rings, by even-odd crossings"""
    n, t = (-u[1], u[0]), []
    for r in rings:
        side = [((p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1], (p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1]) for p in r]
        for (a, s), (b, e) in zip(side, side[1:] + side[:1]):
            if (a < 0) != (b < 0): t.append(s + (e - s) * a / (a - b))
    t.sort()
    if len(t) % 2: raise NotJudged('an outline is not closed')
    return [(max(0, a), min(L, b)) for a, b in zip(t[::2], t[1::2]) if b > 0 and a < L]


def holes(parts, a, b):
    """what of a..b no part covers"""
    out, at = [], a
    for s, e in sorted(parts):
        if s > at: out.append((at, min(s, b)))
        at = max(at, e)
        if at >= b: break
    if at < b: out.append((at, b))
    return [(s, e) for s, e in out if (e - s) * CELL > TOL]


def twice(byid):
    """the longest stretch two different walls both hold"""
    parts, worst, end = sorted((s, e) for q in byid for s, e in q), 0, -1e9
    for s, e in parts: worst = max(worst, min(end, e) - s); end = max(end, e)
    return worst * CELL


def judge(case, seen):
    """compares one solved drawing with what was drawn. Returns (join defects, other defects, biggest hole in mm)"""
    join, other, big = [], [], 0
    W, D = {w['id']: w for w in case['walls']}, case['doors']
    if set(seen['rings']) != set(W): other.append(f'walls in the answer: {sorted(seen["rings"])}, drawn: {sorted(W)}')
    for i, w in W.items():
        got = seen['walls'].get(i) or {}
        if any(abs(got.get(k, 1e9) - w[k]) > 1e-5 for k in ('x1', 'y1', 'x2', 'y2')) or (got.get('thick') or 4.5) != (w.get('thick') or 4.5): other.append(f'the drawn line of {i} was changed')
    for d in D:
        got = seen['doors'].get(d['id']) or {}
        if got.get('wall') != d['wall'] or abs(got.get('s', 1e9) - d['s']) > 1e-5 or got.get('width') != d['width']: other.append(f'door {d["id"]} was changed')
    level = {'plan': seen['rings'], '3D above the door heads': {}, '3D through the doors': {}}
    for p in seen['prisms']:
        for nm, z in (('3D above the door heads', 7.4), ('3D through the doors', 3.0)):
            if p['y0'] < z < p['y1'] and p['part'] != 'glass': level[nm].setdefault(p['id'], []).extend(p['rings'])
    bands = [(d, *frame(W[d['wall']]), thick(W[d['wall']]) / 2) for d in D]
    for i, w in W.items():
        o, u, L = frame(w); n = (-u[1], u[0])
        for f in (-.93, -.61, -.29, .003, .31, .63, .94):      # seven lines along the wall, from face to face
            h = thick(w) / 2 * f; q = (o[0] + n[0] * h + u[0] * 1e-4, o[1] + n[1] * h + u[1] * 1e-4); LL = L - 2e-4
            for nm, rings in level.items():
                by = {k: inside(r, q, u, LL) for k, r in rings.items()}; parts = [x for v in by.values() for x in v]
                if nm != '3D above the door heads':
                    for d, do, du, dL, dh in bands: parts += strip(((do[0] + du[0] * d['s'], do[1] + du[1] * d['s']), du, d['width']), dh, q, u, LL)      # and a door is meant to be open
                for s, e in holes(parts, 0, LL): big = max(big, (e - s) * CELL); join.append(f'{nm}: {(e - s) * CELL:.1f} mm of wall {i} missing, {s * CELL:.0f} mm from its start')
                if i in case.get('whole', ()) and nm != '3D through the doors':
                    for s, e in holes(by.get(i, []), 0, LL): join.append(f'{nm}: another wall cuts {(e - s) * CELL:.1f} mm out of {i}, which must stay whole')
                if nm == 'plan' and (t := twice(by.values())) > TOL: join.append(f'{nm}: {t:.1f} mm along {i} held by two walls')
    for d, o, u, L, h in bands:      # a door is clear over its whole width and the whole thickness of its wall (the wall up to its jambs is looked at above)
        n = (-u[1], u[0])
        for f in (-.9, -.5, .003, .5, .9):
            q = (o[0] + u[0] * d['s'] + n[0] * h * f, o[1] + u[1] * d['s'] + n[1] * h * f)
            for nm in ('plan', '3D through the doors'):
                for s, e in (x for r in level[nm].values() for x in inside(r, q, u, d['width'])):
                    if (e - s) * CELL > TOL: other.append(f'{nm}: {(e - s) * CELL:.0f} mm of wall stands in door {d["id"]}, {d["width"] * CELL:.0f} mm wide')
    # nothing solid where nothing was drawn (a joint may reach a little past the ends that meet in it)
    xs, ys = [p[0] for r in seen['rings'].values() for q in r for p in q], [p[1] for r in seen['rings'].values() for q in r for p in q]
    ends = [((w[a], w[b]), thick(w)) for w in W.values() for a, b in (('x1', 'y1'), ('x2', 'y2'))]; fat = max(map(thick, W.values())); y = min(ys) + .0137 if ys else 0
    while ys and y < max(ys):
        x0, LL = min(xs) - 1, max(xs) - min(xs) + 2; parts = [x for w in W.values() for x in strip(frame(w), thick(w) / 2 + TOL / CELL, (x0, y), (1, 0), LL)]
        for (ex, ey), t in ends:
            r = (t + fat) * .75
            if abs(ey - y) < r: c = math.sqrt(r * r - (ey - y) ** 2); parts.append((ex - c - x0, ex + c - x0))
        for k, r in seen['rings'].items():
            for s, e in inside(r, (x0, y), (1, 0), LL):
                for a, b in holes(parts, s, e): other.append(f'{(b - a) * CELL:.1f} mm of {k} stands where nothing was drawn')
        y += .25
    return list(dict.fromkeys(join)), list(dict.fromkeys(other)), big


def strip(fr, half, q, u, L):
    """where the line q + t*u runs inside a straight strip: fr = (start, direction, length), half its thickness"""
    (ox, oy), d, n, lo, hi = fr[0], fr[1], (-fr[1][1], fr[1][0]), 0, L
    for v, a, b in ((d, 0, fr[2]), (n, -half, half)):
        p, s = (q[0] - ox) * v[0] + (q[1] - oy) * v[1], u[0] * v[0] + u[1] * v[1]
        if abs(s) < 1e-12:
            if not a <= p <= b: return []
        else: x, y = sorted(((a - p) / s, (b - p) / s)); lo, hi = max(lo, x), min(hi, y)
    return [(lo, hi)] if hi > lo else []


def trust_yourself():
    """faults put in on purpose, with no engine involved: a check that misses one of them has no say"""
    case = {'walls': [dict(id='a', x1=0, y1=0, x2=30, y2=0, thick=6)], 'doors': [dict(id='d', wall='a', s=10, width=6)]}; g = 5 / CELL
    box = lambda a, b: [[a, -.5], [b, -.5], [b, .5], [a, .5]]; gap = [box(0, 10), box(16, 20), box(20 + g, 30)]
    def see(r, door_open=True): return dict(walls={'a': case['walls'][0]}, doors={'d': case['doors'][0]}, rings={'a': r}, prisms=[dict(id='a', part='wall', y0=0, y1=8, rings=r)] + ([dict(id='a', part='head', y0=6.67, y1=8, rings=[box(10, 16)])] if door_open else []))
    good, hole, shut = judge(case, see([box(0, 10), box(16, 30)])), judge(case, see(gap)), judge(case, see([box(0, 30)], False))
    two = judge({'walls': [case['walls'][0], dict(case['walls'][0], id='b')], 'doors': []}, dict(walls={k: case['walls'][0] for k in 'ab'}, doors={}, rings={k: [box(0, 30)] for k in 'ab'}, prisms=[dict(id='a', part='wall', y0=0, y1=8, rings=[box(0, 30)])]))
    stray = judge(case, see([box(0, 10), box(16, 30), [[10, 8], [12, 8], [12, 9], [10, 9]]]))
    bad = [n for n, ok in (('a right answer passes', not good[0] and not good[1]), ('5 mm of wall missing', hole[0] and not hole[1] and abs(hole[2] - 5) < .01), ('a door filled in', shut[1] and not shut[0]), ('a wall held twice', two[0]), ('wall where none was drawn', stray[1])) if not ok]
    if bad: raise NotJudged('the check failed its own test: ' + '; '.join(bad))


# ---------- the engine, in a process of its own ----------
def node():
    n = shutil.which('node')
    if not n: raise NotJudged('node is missing')
    for flag in ('--permission', '--experimental-permission'):
        if subprocess.run([n, flag, '--allow-fs-read=/', '-e', '0'], capture_output=True, timeout=20, env={}).returncode == 0: return n, flag
    raise NotJudged('this node cannot be shut in (--permission is missing)')


def fetch(src, work):
    """copies the engine out of the read-only source: plain files only"""
    files = sorted((src / 'src').glob('*.js')) + [src / 'vendor' / v for v in VENDOR]; need = {'walls.js', 'model.js', 'analyze.js', 'prisms.js', 'openings.js', 'curve.js'}
    if not need <= {f.name for f in files}: raise NotJudged('source files are missing: ' + ', '.join(sorted(need - {f.name for f in files})))
    for f in files:
        if f.is_symlink() or f.parent.is_symlink() or not f.is_file(): raise NotJudged(f'{f} is missing or not a plain file')
        to = work / f.relative_to(src); to.parent.mkdir(exist_ok=True); to.write_bytes(f.read_bytes())
    for v, h in VENDOR.items():
        if hashlib.sha256((work / 'vendor' / v).read_bytes()).hexdigest() != h: raise NotJudged(f'vendor/{v} is not the version this check was made for')
    (work / 'package.json').write_text('{"type":"module"}'); shutil.copyfile(REVIEW / 'engine.mjs', work / 'engine.mjs')
    return hashlib.sha256(b''.join(f.name.encode() + b'\0' + hashlib.sha256(f.read_bytes()).digest() for f in files)).hexdigest()


def solve(cases, work, run):
    nonce = secrets.token_hex(16); (work / 'job.json').write_text(json.dumps({'nonce': nonce, 'cases': cases}))
    try: r = subprocess.run([run[0], run[1], f'--allow-fs-read={work}', '--max-old-space-size=512', str(work / 'engine.mjs')], cwd=work, env={}, stdin=subprocess.DEVNULL, capture_output=True, timeout=LIMIT)
    except subprocess.TimeoutExpired: raise NotJudged(f'the engine did not finish in {LIMIT} s')
    line = [x for x in r.stdout.decode('utf8', 'replace').split('\n') if x.startswith(nonce)]
    if r.returncode or len(line) != 1: raise NotJudged('the engine did not answer: ' + ascii(r.stderr.decode('utf8', 'replace')[-600:]))
    try:
        got = json.loads(line[0][32:])['results']
        if [g['name'] for g in got] != [c['name'] for c in cases]: raise ValueError('not the cases that were asked for')
        return got
    except (ValueError, KeyError, TypeError) as e: raise NotJudged(f'the answer cannot be read: {e!r}')


def look(cases, work, run):
    """runs and judges every case: {name: (join defects, other defects, biggest hole)}"""
    out = {}
    for c, g in zip(cases, solve(cases, work, run)):
        try:
            join, other, big = judge(c, g['first'])
            if 'move' in c:
                m = json.loads(json.dumps(c)); w = next(w for w in m['walls'] if w['id'] == c['move']['id'])
                for a, b in (('x1', 'y1'), ('x2', 'y2')): w[a] += c['move']['dx']; w[b] += c['move']['dy']
                j, o, b = judge(m, g['moved']); join += ['after the move, ' + x for x in j]; other += ['after the move, ' + x for x in o]; big = max(big, b)
                if g['undone'] != g['first']: other.append('undo does not bring back the same drawing')
        except (KeyError, TypeError, AttributeError, ValueError, ZeroDivisionError) as e: raise NotJudged(f'{c["name"]}: the answer cannot be read: {e!r}')
        out[c['name']] = join, other, big
    return out


def review(src, seed=None, say=print):
    """the whole check on a source folder. Returns the verdict. It does not look at how well it is shut in: shut_in() does"""
    trust_yourself(); say('self-test: 4 planted faults caught, 1 right answer accepted')
    cases = json.loads((REVIEW / 'cases.json').read_text()); seed = secrets.randbits(32) if seed is None else seed; rnd = random.Random(seed); run = node()
    if sum(c['kind'] == 'join' for c in cases) < 9 or sum(c['kind'] == 'control' for c in cases) < 5: raise NotJudged('cases are missing')
    with tempfile.TemporaryDirectory(prefix='stroom-') as t:
        work = Path(t).resolve(); say(f'source {fetch(Path(src), work)[:16]}, seed {seed}'); got = look([turn(c, rnd) for c in cases], work, run); ran = 0
        for c in cases:
            join, other, big = got[c['name']]; ran += 1; say(f'{"ok  " if not join and not other else "BAD "} {c["name"]}' + (f': {len(join)} join, {len(other)} other, biggest hole {big:.1f} mm' if join or other else ''))
            for x in (join[:2] + other[:3]): say('       ' + x)
        if ran != len(cases): raise NotJudged('a case was skipped')
        if any(o for _, o, _ in got.values()) or any(got[c['name']][0] for c in cases if c['kind'] == 'control'): return 'STROOM_FAIL'
        bad = [c for c in cases if got[c['name']][0]]
        if not bad: return 'STROOM_PASS'
        again = look([turn(c, rnd) for c in bad], work, run); same = [n for n, (j, _, _) in again.items() if j]; say(f'second run, drawn elsewhere: {len(same)} of {len(bad)} again')
        if not same: raise NotJudged('the defects did not come back in a second run')
        return 'STROOM_JOIN_FAIL'


def shut_in(src):
    """the promises the container makes, looked at from inside. Any one broken: no verdict"""
    bad = []
    if os.getuid() != UID or os.geteuid() != UID: bad.append(f'runs as user {os.getuid()}, not {UID}')
    for p in (src, REVIEW):
        if not p.is_dir(): bad.append(f'{p} is missing')
        elif os.access(p, os.W_OK): bad.append(f'{p} can be written to')
    if src.is_dir() and not os.statvfs(src).f_flag & os.ST_RDONLY: bad.append(f'{src} is not mounted read-only')
    try:
        with tempfile.TemporaryFile(dir='/tmp') as f: f.write(b'x')
    except OSError: bad.append('/tmp cannot be written to')
    try: caps = [x.split()[1] for x in Path('/proc/self/status').read_text().splitlines() if x.startswith('CapEff')]
    except OSError: caps = []
    if not caps or int(caps[0], 16): bad.append('has capabilities, or they cannot be read')
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:      # sends nothing: it only asks whether there is a way out
        try: s.connect(('192.0.2.1', 9)); bad.append('there is a network')
        except OSError: pass
    if any(Path(p).exists() for p in ('/var/run/docker.sock', '/run/docker.sock')): bad.append('the Docker socket is in here')
    if bad: raise NotJudged('; '.join(bad))


def main():
    src = Path('/src')
    try: shut_in(src); verdict = review(src, say=lambda x: print(x, flush=True))
    except NotJudged as e: print(f'not judged: {e}'); verdict = 'STROOM_ERROR'
    except Exception as e: print(f'not judged: {e!r}'); verdict = 'STROOM_ERROR'
    print(verdict, flush=True); return {'STROOM_PASS': 0, 'STROOM_JOIN_FAIL': 1, 'STROOM_FAIL': 2}.get(verdict, 3)


if __name__ == '__main__': sys.exit(main())
