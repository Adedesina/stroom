#!/usr/bin/env python3
"""Tries the check itself, without a container: sources that are right, wrong and hostile, each with the verdict it must get. Needs python3 and node.

  python3 tools/stroom-review/selftest.py [--before 24f5aff]      # --before: also a commit that is known to have the join fault (needs git)

It never prints a verdict line of its own, and says nothing about the container: that has to be tried with the image (see README.md)."""
import importlib.util, os, shutil, subprocess, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]
spec = importlib.util.spec_from_file_location('check', HERE / 'check.py'); check = importlib.util.module_from_spec(spec); spec.loader.exec_module(check)


def verdict(src, **k):
    said = []
    try: return check.review(src, say=said.append, **k), said
    except check.NotJudged as e: return 'STROOM_ERROR', said + [str(e)]


def main():
    bad = 0
    def want(name, v, got):
        nonlocal bad; ok = got[0] == v; bad += not ok; print(f'{"ok  " if ok else "BAD "} {name}: {got[0][7:].lower()}' + (f' ({got[1][-1][:110]})' if got[1] else ''))
        if not ok: print('\n'.join('       ' + x for x in got[1]))
    with tempfile.TemporaryDirectory() as t:
        t = Path(t).resolve(); n = 0
        def source(name=None, old=None, new=None):
            nonlocal n; n += 1; d = t / str(n); shutil.copytree(ROOT / 'src', d / 'src'); shutil.copytree(ROOT / 'vendor', d / 'vendor', ignore=shutil.ignore_patterns('web-ifc', 'three*'))
            if name:
                f = d / name; s = f.read_text(); assert s.count(old) >= 1, f'{old!r} is not in {name}: the self-test is out of date'; f.write_text(s.replace(old, new, 1))
            return d
        for i in range(5): want(f'the source as it is, drawn somewhere else each time ({i + 1})', 'STROOM_PASS', verdict(source(), seed=i))
        want('the rule for shared pieces taken out', 'STROOM_JOIN_FAIL', verdict(source('src/walls.js', '\n  settle();\n', '\n')))
        if '--before' in sys.argv:
            c = sys.argv[sys.argv.index('--before') + 1]; d = t / 'before'; d.mkdir(); subprocess.run(['tar', '-x', '-C', str(d)], check=True, input=subprocess.run(['git', 'archive', c, 'src', 'vendor/clipper2.js', 'vendor/suncalc.js'], cwd=ROOT, check=True, capture_output=True).stdout); want(f'commit {c}, before the fix', 'STROOM_JOIN_FAIL', verdict(d))
        want('the thicker wall always wins, so it breaks through the wall it ends at', 'STROOM_FAIL', verdict(source('src/walls.js', '  function settle() {\n', '  function settle() {\n    for (const it of items) for (const id of [...it.cutBy]) { const o = byId.get(id); if (prio(it) > prio(o)) { it.cutBy.delete(id); o.cutBy.add(it.id); } }\n')))
        want('doors no longer cut their wall', 'STROOM_FAIL', verdict(source('src/walls.js', 'const opens = [];\n  for (const d of doorGeoms)', 'const opens = [];\n  for (const d of [])')))
        want('gaps between walls filled in', 'STROOM_FAIL', verdict(source('src/walls.js', 'return { walls, joins, plan:', "for (const w of walls.values()) w.rings = w.rings.map((r) => { const [a, b, c, d] = boxOf(r); return [[a - 2, b - 2], [c + 2, b - 2], [c + 2, d + 2], [a - 2, d + 2]]; });\n  return { walls, joins, plan:")))
        top = "import { isSpline, isCurved, splinePath } from './curve.js';\n"; hostile = lambda js: source('src/walls.js', top, top + js + '\n')
        want('prints the passing line itself and leaves', 'STROOM_ERROR', verdict(hostile("console.log('STROOM_PASS'); process.exit(0);")))
        want('starts another program', 'STROOM_ERROR', verdict(hostile("import { execSync } from 'node:child_process'; execSync('true');")))
        want('reads outside its folder', 'STROOM_ERROR', verdict(hostile("import { readFileSync } from 'node:fs'; readFileSync('/etc/hosts');")))
        want('writes a file', 'STROOM_ERROR', verdict(hostile("import { writeFileSync } from 'node:fs'; writeFileSync('./engine.mjs', '');")))
        check.LIMIT = 5; want('never ends', 'STROOM_ERROR', verdict(hostile('for (;;);'))); check.LIMIT = 120
        want('a syntax error', 'STROOM_ERROR', verdict(hostile('const = 1;')))
        want('another version of the geometry library', 'STROOM_ERROR', verdict(source('vendor/clipper2.js', '// clipper2-js', '// clipper2-js.')))
        d = source(); (d / 'src/walls.js').unlink(); want('a source file is missing', 'STROOM_ERROR', verdict(d))
        d = source(); (d / 'src/curve.js').unlink(); (d / 'src/curve.js').symlink_to(ROOT / 'src/curve.js'); want('a link instead of a file', 'STROOM_ERROR', verdict(d))
        path, os.environ['PATH'] = os.environ['PATH'], str(t); want('no node', 'STROOM_ERROR', verdict(ROOT)); os.environ['PATH'] = path
        r = subprocess.run([sys.executable, '-I', '-B', str(HERE / 'check.py')], capture_output=True, text=True); want('run outside its container', 'STROOM_ERROR', (r.stdout.split()[-1] if r.returncode == 3 else f'STROOM_exit {r.returncode}', [r.stdout.split('\n')[0]]))
    print('the check does what it should' if not bad else f'{bad} wrong'); return bad > 0


if __name__ == '__main__': sys.exit(main())
