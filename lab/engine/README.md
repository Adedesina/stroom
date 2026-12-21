# Snapshot, not a fork

`distribute.js` and `profile.js` are byte-for-byte copies of `src/distribute.js` and `src/profile.js` from `feat/opening-editor`
at `221ed3f147e7b05fbddc457670d417b635baf7bf`, taken 2026-12-20. That branch was not merged here, because merging needs the owner.

Do not edit them. When `feat/opening-editor` reaches the branch the lab is based on, delete this folder and point the imports
in `lab/elevation/` at `../../src/`. `tests/lab/run.py` fails if a copy differs from its source.
