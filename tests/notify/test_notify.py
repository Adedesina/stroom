"""The change notifier, on throwaway git projects in a temporary folder (test data). Run: python3 tests/notify/test_notify.py"""
import json, os, shutil, subprocess, sys, tempfile, time, unittest
from pathlib import Path
TOOL = Path(__file__).resolve().parents[2] / 'tools/notify/notify.py'; SECRET = 'sk-test-DO-NOT-LEAK'


class T(unittest.TestCase):
    def setUp(s):
        s.r = Path(tempfile.mkdtemp(prefix='stroom-notify-')).resolve(); s.addCleanup(shutil.rmtree, s.r, True)
        for d in ('src', 'docs/editor/shots', 'docs/deficiencies/sediment-tower', '.claude/notify'): (s.r / d).mkdir(parents=True)
        (s.r / '.gitignore').write_text('.claude/notify/\n'); (s.r / 'src/walls.js').write_text('one'); s.git('init', '-q'); s.commit('start'); s.cfg(window_s=1); s.cli('baseline')
    def git(s, *a): return subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', *a], cwd=s.r, check=True, capture_output=True, text=True).stdout
    def commit(s, m): s.git('add', '-A'); s.git('commit', '-qm', m)
    def cfg(s, **k): (s.r / '.claude/notify/config.json').write_text(json.dumps(k))
    def cli(s, *a): return subprocess.run([sys.executable, str(TOOL), *a, '--root', str(s.r)], check=True, capture_output=True, text=True).stdout
    def hook(s, event='PostToolUse', tool='Bash', inp=None, **k):
        ev = {'hook_event_name': event, 'session_id': 'x', 'transcript_path': f'/Users/someone/{SECRET}.jsonl', 'cwd': str(s.r), 'tool_name': tool, 'tool_use_id': str(time.time_ns()), 'tool_input': inp or {'command': f'echo {SECRET}'}, **k}
        p = subprocess.run([sys.executable, str(TOOL), 'hook', '--root', str(s.r)], input=json.dumps(ev), capture_output=True, text=True); s.assertEqual((p.returncode, p.stdout, p.stderr), (0, '', ''))
    def rows(s, f): p = s.r / '.claude/notify' / f; return [json.loads(l) for l in p.read_text().splitlines()] if p.exists() else []
    sent = property(lambda s: s.rows('sink.jsonl')); log = property(lambda s: s.rows('events.jsonl'))

    def test_read_noop_and_touch_are_silent(s):
        s.hook(); s.hook(tool='Edit'); (s.r / 'src/walls.js').write_text('one'); os.utime(s.r / 'src/walls.js'); s.hook(); s.assertEqual(s.sent, [])
    def test_script_edit_alerts_at_once(s):
        t = time.time(); subprocess.run([sys.executable, '-c', "open('src/walls.js','w').write('two')"], cwd=s.r, check=True); s.hook(); took = time.time() - t
        s.assertEqual([m['kind'] for m in s.sent], ['edit']); s.assertIn('walls.js', s.sent[0]['body']); s.assertIn('not tested', s.sent[0]['title']); s.assertLess(took, 2); s.assertLess(s.log[-1]['from_change_ms'], 2000)
    def test_untracked_model_and_new_file(s):
        (s.r / 'docs/deficiencies/sediment-tower/sediment-tower-corrected.json').write_text('{}'); s.hook(); s.assertEqual(s.sent[0]['kind'], 'model'); s.assertIn('Working model added', s.sent[0]['body'])
    def test_commit_is_not_reported_as_a_second_edit(s):
        (s.r / 'src/walls.js').write_text('two'); s.hook(); time.sleep(1.1); s.commit(SECRET); s.hook(); s.assertEqual([m['kind'] for m in s.sent], ['edit', 'commit'])
    def test_rapid_repeats_become_one_more(s):
        for i in range(6): (s.r / 'src/walls.js').write_text(f'v{i}'); (s.r / f'src/n{i}.js').write_text('x'); s.hook()
        s.assertEqual(len(s.sent), 1); time.sleep(1.8); s.assertEqual(len(s.sent), 2); s.assertIn('6 files', s.sent[1]['body']); time.sleep(1.3); s.assertEqual(len(s.sent), 2)
    def test_change_undone_inside_the_window_is_dropped(s):
        (s.r / 'src/walls.js').write_text('two'); s.hook(); (s.r / 'src/a.js').write_text('x'); s.hook(); (s.r / 'src/a.js').unlink(); time.sleep(1.8); s.assertEqual(len(s.sent), 1)
    def test_generated_and_own_files_are_silent(s):
        for f in ('docs/editor/shots/a.png', '.claude/settings.local.json', 'x.log', 'src/__pycache__/a.pyc', 'tools/notify/x.py'): p = s.r / f; p.parent.mkdir(parents=True, exist_ok=True); p.write_text('x')
        s.hook(); s.assertEqual(s.sent, [])
    def test_failed_tool(s):
        s.hook('PostToolUseFailure', error=f'Exit code 1\n{SECRET}'); s.assertEqual(s.sent, [])                  # failed, changed nothing, was no check
        (s.r / 'src/walls.js').write_text('half'); s.hook('PostToolUseFailure', error='Exit code 1'); s.assertEqual(s.sent[0]['kind'], 'edit'); s.assertIn('ended with an error', s.sent[0]['body'])
    def test_checks_passed_failed_unknown(s):
        c = {'command': 'python tests/e2e/run.py W22'}
        s.hook(inp=c, tool_response={'stdout': '\n3/3 passed'}); s.hook('PostToolUseFailure', inp=c, error='Exit code 1\n1/3 passed'); s.hook('PostToolUseFailure', inp=c, error='Exit code 1\nTraceback'); s.hook(inp=c, tool_response={'stdout': 'no numbers'}); s.hook('PostToolUseFailure', inp=c, error='stopped', is_interrupt=True)
        s.hook(inp={'command': 'grep -n passed tests/e2e/run.py'}, tool_response={'stdout': '9/9 passed'}); s.hook(inp={'command': 'cat old.txt'}, tool_response={'stdout': '9/9 passed'})
        s.assertEqual([m['kind'] for m in s.sent], ['tested', 'check_failed', 'check_failed']); s.assertIn('2 of 3 checks failed', s.sent[1]['body'])
    def test_full_run_is_read_from_its_results_file(s):
        s.hook(); f = s.r / 'docs/editor/results.json'; s.assertEqual(s.sent, [])
        f.write_text(json.dumps({'results': [{'pass': True}]})); s.hook(); n = len(s.sent); f.write_text(json.dumps({'results': [{'pass': True}, {'pass': False}]})); s.hook(); s.hook(); s.assertEqual([m['kind'] for m in s.sent][n:], ['check_failed'])
    def test_owner_decision(s):
        s.hook('PreToolUse', 'AskUserQuestion', {'questions': [SECRET]}); s.hook('PostToolUse', 'mcp__ccd_turn__wrap_up', {'recap': 'done'}); s.hook('PostToolUse', 'mcp__ccd_turn__wrap_up', {'ask': SECRET}); s.hook('PostToolUse', 'AskUserQuestion', {'questions': []})
        s.assertEqual([m['kind'] for m in s.sent], ['decision_needed', 'decision_needed', 'decision_made'])
    def test_retries_are_bounded_and_deduplicated(s):
        n = s.r / '.claude/notify'; (n / 'fail_next.json').write_text('2'); (s.r / 'src/walls.js').write_text('two'); s.hook(); s.assertEqual(len(s.sent), 1); s.assertEqual(s.log[-1]['attempts'], 3)
        (n / 'fail_next.json').write_text('99'); time.sleep(1.1); (s.r / 'src/walls.js').write_text('three'); t = time.time(); s.hook(); s.assertLess(time.time() - t, 3); s.assertEqual(s.log[-1]['status'], 'gave up'); s.assertEqual(json.loads((n / 'fail_next.json').read_text()), 96); s.assertEqual(list((n / 'outbox').iterdir()), [])
        s.hook(); s.assertEqual(len(s.sent), 1)
    def test_two_hooks_at_once_send_one(s):
        (s.r / 'src/walls.js').write_text('two'); ev = json.dumps({'hook_event_name': 'PostToolUse', 'tool_name': 'Bash', 'tool_input': {}})
        ps = [subprocess.Popen([sys.executable, str(TOOL), 'hook', '--root', str(s.r)], stdin=subprocess.PIPE, text=True) for _ in range(6)]; [p.communicate(ev) for p in ps]; s.assertEqual(len(s.sent), 1)
    def test_nothing_private_leaves(s):
        (s.r / f'src/{SECRET}.js').write_text(SECRET); (s.r / '.env').write_text(SECRET); (s.r / 'credentials.json').write_text(SECRET); s.hook(tool_response={'stdout': SECRET}); s.commit(SECRET); time.sleep(1.1); s.hook()
        out = json.dumps(s.sent) + json.dumps(s.log); s.assertTrue(s.sent)
        for x in (str(s.r), '/Users/', 'credentials.json', '.env', 'transcript', 'echo '): s.assertNotIn(x, out)
    def test_external_and_off_send_nothing(s):
        for a, w in (('external', 'not sent'), ('off', 'logged only')): s.cfg(adapter=a, window_s=0); (s.r / 'src/walls.js').write_text(a); s.hook(); s.assertEqual(s.sent, []); s.assertIn(w, s.log[-1]['status'])
    def test_enable_disable_keep_other_settings(s):
        p = s.r / '.claude/settings.local.json'; mine = {'model': 'x', 'hooks': {'Stop': [{'hooks': [{'type': 'command', 'command': 'true'}]}]}}; p.write_text(json.dumps(mine)); s.cli('enable'); s.cli('enable'); d = json.loads(p.read_text())
        s.assertEqual(len(d['hooks']['Stop']), 2); s.assertTrue(all(h['async'] for g in d['hooks']['PostToolUse'] for h in g['hooks'])); s.cli('disable'); s.assertEqual(json.loads(p.read_text()), mine)


if __name__ == '__main__':
    r = unittest.main(exit=False).result; bad = len(r.failures) + len(r.errors); print(f'{r.testsRun - bad}/{r.testsRun} passed'); sys.exit(bool(bad))
