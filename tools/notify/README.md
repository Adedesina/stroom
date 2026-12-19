# Local change notifier

Says when something in this project really changed, right after the Claude Code step that changed it. It runs on this
computer only: no model calls, no polling, no network.

```bash
python3 tools/notify/notify.py enable
```
```bash
python3 tools/notify/notify.py status
```
```bash
python3 tools/notify/notify.py disable
```

`enable` adds hooks to this project's `.claude/settings.local.json` (not in git) and takes the current files as already
known. `disable` removes only those hooks. Global settings are never touched.

| Message | When |
|---|---|
| Stroom changed, not tested | a file's content changed: tools, scripts, untracked files, the working model |
| Stroom commit | the current commit moved |
| Stroom tested / Stroom check failed | a test command printed its counts, or a full browser run wrote new results |
| Stroom needs your decision / decision received | a question is waiting, or was answered |

- The first change goes out at once. More changes within 10 seconds go out together at the end of that time.
- Reads, rewrites with the same content, test screenshots, caches and the notifier's own files are skipped.
- Delivery is tried 3 times at most. The same message is not sent twice.
- A message holds fixed wording, counts, areas and up to three file names. Names that look private are left out. It never
  holds source, commands, transcripts, commit messages or folder paths.

**Delivery** is set by `adapter` in `.claude/notify/config.json`, for example `{"adapter": "off"}`:
`sink` (default) writes to `.claude/notify/sink.jsonl`; `off` keeps only the event log; `external` is a placeholder that
sends nothing until the owner names a destination. The event log is `.claude/notify/events.jsonl`.

**Limits.** A change is noticed when a step ends. One made by a background command, or outside Claude Code, waits for the
next step. A browser run started in the background is reported from its results file; other background tests are not.

Tests, on temporary projects: `python3 tests/notify/test_notify.py`
