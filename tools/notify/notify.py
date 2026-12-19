#!/usr/bin/env python3
"""Local change notifier for this project (see README.md beside this file).

Claude Code hooks call `notify.py hook` after each step. It compares the project's files with the last state it announced
(by content, so scripts, untracked files and commits count, and touching a file does not) and hands a short message to
the chosen delivery adapter. No model calls, no polling, no network. Python standard library only.

    python3 tools/notify/notify.py enable | disable | status | baseline
"""
import argparse, fcntl, fnmatch, hashlib, json, os, re, subprocess, sys, time, uuid
from pathlib import Path

ME = 'tools/notify/notify.py'
DEFAULTS = {
    'adapter': 'sink',            # sink = a local file (offline) | off = event log only | external = held back until a destination is agreed
    'window_s': 10,               # the first change goes out at once; more within this time are sent together at its end
    'retries': 3, 'backoff_s': [0.2, 0.6],
    # generated files, and the notifier's own: never a change worth an alert
    'ignore': ['.claude/*', 'tools/notify/*', 'tests/notify/*', 'docs/editor/shots/*', 'docs/editor/results.json', 'dist/*', '*__pycache__*', '*.pyc', '*.log', '*.tmp', '*.swp', '*~', '*.DS_Store'],
    'model': ['docs/deficiencies/sediment-tower/sediment-tower*.json'],      # the working model, named as such
    'results': 'docs/editor/results.json',                                  # written by a full browser test run
    'test_commands': [r'python[\d.]*\s+(-\S+\s+)*\S*tests/e2e/run\.py', r'python[\d.]*\s+(-\S+\s+)*\S*(units\.py|tests/notify/\S+\.py)', r'\b(pytest|npm test|npm run test)\b'],
}
AREAS = {'src', 'tests', 'docs', 'tools', 'site', 'sitekit', 'api', 'vendor'}
PRIVATE = re.compile(r'(^\.|env|secret|token|credential|passw|private|\.pem$|\.key$|id_rsa)', re.I)
COUNTS = (re.compile(r'(\d+)\s*/\s*(\d+) passed'), re.compile(r'(\d+) pass(?:ed)?\b[ ,]+(\d+) fail'))


class Notifier:
    def __init__(self, root):
        self.root = Path(root).resolve(); self.dir = self.root / '.claude/notify'; self.dir.mkdir(parents=True, exist_ok=True)
        self.cfg = {**DEFAULTS, **(self.read('config.json') or {})}

    # ---------- small local files ----------
    def read(self, name):
        try: return json.loads((self.dir / name).read_text())
        except (OSError, ValueError): return None

    def write(self, name, data):
        p = self.dir / name; t = p.with_name(f'{p.name}.{os.getpid()}.new'); p.parent.mkdir(exist_ok=True); t.write_text(json.dumps(data)); os.replace(t, p)

    def log(self, **e):
        p = self.dir / 'events.jsonl'
        if p.exists() and p.stat().st_size > 1_000_000: os.replace(p, self.dir / 'events.1.jsonl')
        with open(p, 'a') as f: f.write(json.dumps({'at': round(time.time(), 3), **e}) + '\n')

    def lock(self, name):
        f = open(self.dir / name, 'a'); fcntl.flock(f, fcntl.LOCK_EX); return f       # let go when closed, also if the process dies

    # ---------- what the project holds now ----------
    def git(self, *a):
        r = subprocess.run(['git', *a], cwd=self.root, capture_output=True, timeout=20, env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
        return r.stdout.decode('utf8', 'surrogateescape') if r.returncode == 0 else None

    def scan(self, cache):
        """{path: content hash}. A file is read again only when its size, times or inode changed."""
        names = self.git('ls-files', '-co', '--exclude-standard', '-z')
        if names is None: raise RuntimeError('git')
        now, fresh = {}, {}
        for n in set(names.split('\0')) - {''}:
            if any(fnmatch.fnmatch(n, g) for g in self.cfg['ignore']): continue
            p = self.root / n
            try:
                st = os.lstat(p); key = [st.st_mtime_ns, st.st_ctime_ns, st.st_size, st.st_ino]; old = cache.get(n)
                if old and old[0] == key: h = old[1]
                elif os.path.islink(p): h = 'link:' + hashlib.sha1(os.fsencode(os.readlink(p))).hexdigest()
                elif os.path.isfile(p):
                    s = hashlib.sha1()
                    with open(p, 'rb') as f:
                        for b in iter(lambda: f.read(1 << 20), b''): s.update(b)
                    h = s.hexdigest()
                else: continue
            except OSError: continue          # gone, or not readable: as if it were not there
            now[n] = h; fresh[n] = [key, h]
        return now, fresh, (self.git('rev-parse', '-q', '--verify', 'HEAD') or '').strip()

    def baseline(self):
        now, cache, head = self.scan({}); self.write('state.json', {'told': now, 'cache': cache, 'head': head, 'last': 0, 'flush_at': 0, 'seen': []}); return len(now)

    # ---------- messages: fixed wording, counts and short names only ----------
    def describe(self, told, now, old_head, head, failed):
        ch = {n: 'added' if n not in told else 'removed' if n not in now else 'changed' for n in set(told) | set(now) if told.get(n) != now.get(n)}
        model = sorted(n for n in ch if any(fnmatch.fnmatch(n, g) for g in self.cfg['model'])); rest = sorted(set(ch) - set(model)); out, kinds = [], []
        if head != old_head and head:
            kinds.append('commit'); on = not old_head or self.git('merge-base', '--is-ancestor', old_head, head) is not None
            out.append(f'Commit {head[:7]}.' if on else f'History moved to {head[:7]}.')
        if model: kinds.append('model'); out.append('Working model ' + ', '.join(sorted({ch[n] for n in model})) + '.')
        if rest:
            kinds.append('edit'); by = {}
            for n in rest: a = n.split('/')[0] if '/' in n else 'top level'; a = a if a in AREAS or a == 'top level' else 'other'; by[a] = by.get(a, 0) + 1
            names = [b for b in (n.split('/')[-1] for n in rest) if not PRIVATE.search(b) and re.fullmatch(r'[\w.\- ]{1,40}', b)][:3]
            out.append(f"{len(rest)} file{'s' * (len(rest) > 1)} changed ({', '.join(f'{k} {v}' for k, v in sorted(by.items()))})" + (f": {', '.join(names)}" + (' and more' if len(rest) > len(names) else '') if names else '') + '.')
        if not kinds: return None
        if failed: out.append('The step ended with an error.')
        newest = max([os.lstat(self.root / n).st_mtime for n in ch if n in now and os.path.lexists(self.root / n)] or [0])
        key = json.dumps([sorted((n, now.get(n)) for n in ch), old_head, head])
        return {'kind': '+'.join(kinds), 'title': 'Stroom changed, not tested' if kinds != ['commit'] else 'Stroom commit', 'body': ' '.join(out), 'key': key, 'changed_at': newest or None}

    def tests(self, ev):
        """A tested result needs numbers from the run itself. Without them a pass is never claimed."""
        name, inp = ev.get('tool_name'), ev.get('tool_input') or {}
        if name != 'Bash' or inp.get('run_in_background') or not any(re.search(c, str(inp.get('command', ''))) for c in self.cfg['test_commands']): return None
        bad = ev.get('hook_event_name') == 'PostToolUseFailure'; r = ev.get('tool_response'); text = str(ev.get('error', '')) if bad else r.get('stdout', '') if isinstance(r, dict) else str(r or '')
        if bad and ev.get('is_interrupt'): return None
        ok = total = 0
        for a, b in COUNTS[0].findall(text): ok += int(a); total += int(b)
        for a, b in COUNTS[1].findall(text): ok += int(a); total += int(a) + int(b)
        if not total: return self.result(None, None, ev) if bad else None
        return self.result(ok, total, ev, bad)

    def result(self, ok, total, ev, bad=False):
        if total is None: t, b, k = 'Stroom check failed', 'A test run stopped with an error before giving a result.', 'check_failed'
        elif ok < total: t, b, k = 'Stroom check failed', f'{total - ok} of {total} checks failed.', 'check_failed'
        elif bad: t, b, k = 'Stroom check failed', f'{ok} of {total} checks passed, but the step ended with an error.', 'check_failed'
        else: t, b, k = 'Stroom tested', f'{ok} of {total} checks passed.', 'tested'
        return {'kind': k, 'title': t, 'body': b, 'key': f"{k}:{ok}:{total}:{ev.get('tool_use_id') or ev.get('run')}"}

    def results_file(self, st, moved):
        p = self.root / self.cfg['results']
        try: raw = p.read_bytes()
        except OSError: return None
        h = hashlib.sha1(raw).hexdigest()
        if st.get('results') == h: return None
        first = 'results' not in st; st['results'] = h
        if first or moved or time.time() - p.stat().st_mtime > 900: return None       # first sight, or brought in by git: not a run
        try: d = json.loads(raw); rs = d['results']; return self.result(sum(bool(r['pass']) for r in rs), len(rs), {'run': h}) if rs else None
        except (ValueError, KeyError, TypeError): return None

    def decision(self, ev):
        n, i, e = ev.get('tool_name') or '', ev.get('tool_input') or {}, ev.get('hook_event_name')
        asks = n == 'AskUserQuestion' and e == 'PreToolUse' or n.endswith('__wrap_up') and e == 'PostToolUse' and i.get('ask')
        if asks: return {'kind': 'decision_needed', 'title': 'Stroom needs your decision', 'body': 'A question is waiting in the Claude session.', 'key': f"ask:{ev.get('tool_use_id')}"}
        if n == 'AskUserQuestion' and e == 'PostToolUse': return {'kind': 'decision_made', 'title': 'Stroom decision received', 'body': 'A question was answered in the Claude session.', 'key': f"answer:{ev.get('tool_use_id')}"}

    # ---------- the hook ----------
    def queue(self, st, m, t0):
        i = hashlib.sha1(m.pop('key').encode('utf8', 'surrogateescape')).hexdigest()[:16]
        if i in st['seen']: self.log(id=i, kind=m['kind'], status='duplicate'); return
        st['seen'] = (st['seen'] + [i])[-200:]; self.write(f'outbox/{time.time_ns()}-{i}.json', {'id': i, **m, 'hook_at': t0, 'attempts': 0}); self.log(id=i, kind=m['kind'], title=m['title'], body=m['body'], status='queued')

    def change(self, st, t0, failed=False, flush=False):
        now, st['cache'], head = self.scan(st.get('cache') or {}); moved = head != st['head']; r = self.results_file(st, moved)
        if r: self.queue(st, r, t0)
        m = self.describe(st['told'], now, st['head'], head, failed or st.get('failed'))
        if not m: st['failed'] = False; return
        t = time.time(); wait = st['last'] + self.cfg['window_s'] - t
        if wait > 0 and not flush:
            st['failed'] = bool(failed or st.get('failed'))
            if st['flush_at'] < t:            # one timer per window, in its own process, so nothing waits for it
                st['flush_at'] = t + wait
                subprocess.Popen([sys.executable, os.path.abspath(__file__), 'flush', '--root', str(self.root), '--at', str(st['flush_at'])], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            self.log(kind=m['kind'], status='held for the next message'); return
        # The time since the change means nothing for one that waited: only a first alert is timed from the file.
        if flush: m['changed_at'] = None; m['coalesced'] = True
        self.queue(st, m, t0); st.update(told=now, head=head, last=t, failed=False)

    def hook(self, ev, t0):
        e = ev.get('hook_event_name')
        with self.lock('state.lock'):
            st = self.read('state.json')
            if st is None: self.baseline(); self.log(kind='baseline', status='taken'); return
            for m in (self.decision(ev), self.tests(ev)):
                if m: self.queue(st, m, t0)
            if e != 'PreToolUse': self.change(st, t0, failed=e == 'PostToolUseFailure')
            self.write('state.json', st)
        self.drain()

    def flush(self, at):
        time.sleep(max(0, min(at - time.time(), 60)))
        with self.lock('state.lock'):
            st = self.read('state.json')
            if not st or abs(st['flush_at'] - at) > .001: return
            st['flush_at'] = 0; self.change(st, time.time(), flush=True); self.write('state.json', st)
        self.drain()

    # ---------- delivery ----------
    def drain(self):
        with self.lock('deliver.lock'):
            for p in sorted((self.dir / 'outbox').glob('*.json')):
                try: m = json.loads(p.read_text())
                except (OSError, ValueError): p.unlink(missing_ok=True); continue
                while True:
                    m['attempts'] += 1; p.write_text(json.dumps(m))         # counted before trying, so a crash cannot retry for ever
                    if m['attempts'] > self.cfg['retries']: self.log(id=m['id'], kind=m['kind'], status='gave up', attempts=self.cfg['retries']); break
                    try: status = ADAPTERS[self.cfg['adapter']](self, {k: m[k] for k in ('id', 'kind', 'title', 'body')})
                    except Exception as x:
                        self.log(id=m['id'], kind=m['kind'], status='attempt failed', attempt=m['attempts'], error=type(x).__name__)
                        if m['attempts'] < self.cfg['retries']: time.sleep(self.cfg['backoff_s'][min(m['attempts'], len(self.cfg['backoff_s'])) - 1])
                        continue
                    t = time.time(); self.log(id=m['id'], kind=m['kind'], status=status, attempts=m['attempts'], from_hook_ms=round((t - m['hook_at']) * 1000), from_change_ms=round((t - m['changed_at']) * 1000) if m.get('changed_at') else None, coalesced=bool(m.get('coalesced'))); break
                p.unlink(missing_ok=True)


# ---------- adapters: take {id, kind, title, body}, return a status, raise to be tried again ----------
def sink(n, msg):
    left = n.read('fail_next.json') or 0                # test aid: make the next attempts fail
    if left: n.write('fail_next.json', left - 1); raise OSError('test')
    p = n.dir / 'sink.jsonl'
    if p.exists() and any(f'"{msg["id"]}"' in l for l in p.read_text().splitlines()[-200:]): return 'already in the local sink'
    with open(p, 'a') as f: f.write(json.dumps(msg) + '\n')
    return 'written to the local sink'

ADAPTERS = {'sink': sink, 'off': lambda n, m: 'logged only', 'external': lambda n, m: 'not sent: external delivery is off until a destination is agreed'}


# ---------- turning it on and off: only this project's .claude/settings.local.json ----------
CMD = f'f="$CLAUDE_PROJECT_DIR/{ME}"; [ -f "$f" ] && python3 "$f" hook --root "$CLAUDE_PROJECT_DIR" >/dev/null 2>&1 || true'
EVENTS = {'SessionStart': None, 'PreToolUse': 'AskUserQuestion', 'PostToolUse': 'Bash|Edit|Write|NotebookEdit|AskUserQuestion|mcp__ccd_turn__wrap_up', 'PostToolUseFailure': 'Bash|Edit|Write|NotebookEdit', 'SubagentStop': None, 'Stop': None}

def settings(root, on):
    p = Path(root) / '.claude/settings.local.json'; d = json.loads(p.read_text()) if p.exists() else {}; hooks = d.get('hooks', {})
    for e in list(hooks):                       # take out ours only; other hooks stay as they are
        kept = []
        for g in hooks[e]:
            hs = [h for h in g.get('hooks', []) if ME not in h.get('command', '')]
            if hs or not g.get('hooks'): kept.append({**g, 'hooks': hs})
        if kept: hooks[e] = kept
        else: del hooks[e]
    if on:
        for e, m in EVENTS.items(): hooks.setdefault(e, []).append({**({'matcher': m} if m else {}), 'hooks': [{'type': 'command', 'command': CMD, 'async': True, 'timeout': 30}]})
    if hooks: d['hooks'] = hooks
    else: d.pop('hooks', None)
    if d: p.parent.mkdir(exist_ok=True); t = p.with_suffix('.new'); t.write_text(json.dumps(d, indent=2) + '\n'); os.replace(t, p)
    elif p.exists(): p.unlink()


def main():
    t0 = time.time(); a = argparse.ArgumentParser(); a.add_argument('do', choices=['enable', 'disable', 'status', 'baseline', 'hook', 'flush']); a.add_argument('--root', default=str(Path(__file__).resolve().parents[2])); a.add_argument('--at', type=float, default=0); o = a.parse_args()
    n = Notifier(o.root)
    if o.do in ('hook', 'flush'):               # never disturbs the session: no output, always exit 0
        try: n.hook(json.load(sys.stdin), t0) if o.do == 'hook' else n.flush(o.at)
        except Exception as x:
            try: n.log(kind='notifier', status='error', error=type(x).__name__)
            except OSError: pass
        return
    if o.do == 'baseline': print(f'{n.baseline()} files noted as already known'); return
    if o.do == 'enable':
        with n.lock('state.lock'): c = n.baseline()
        settings(o.root, True); print(f'On for this project. {c} files noted. Delivery: {n.cfg["adapter"]}. If no event shows up after the next change, start a new Claude Code session here.')
    elif o.do == 'disable': settings(o.root, False); print('Off. The event log is kept in .claude/notify/.')
    else:
        p = n.root / '.claude/settings.local.json'; print('Hooks:', 'on' if p.exists() and ME in p.read_text() else 'off', '| delivery:', n.cfg['adapter'], '| waiting:', len(list((n.dir / 'outbox').glob('*.json'))))
        f = n.dir / 'events.jsonl'
        for l in (f.read_text().splitlines()[-12:] if f.exists() else []): d = json.loads(l); print(time.strftime('%H:%M:%S', time.localtime(d.pop('at'))), ' '.join(f'{k}={v}' for k, v in d.items() if v is not None))


if __name__ == '__main__': main()
