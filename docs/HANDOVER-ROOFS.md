# Handover: roofs, 23 December 2026

For the next session, on another computer. Branch `join/columns`: `house/benchmark` (on top of `feat/dormers`, 8cc13e4) joined with the columns and beams of `claude/confident-lamport-sayv9h` (e2a3f7e). Read `CLAUDE.md`, then `docs/geometry/ROOFS.md`.

## The owner's rules
- Use only what the editor can do. If it cannot do it, build that ability first. No stand-in shapes, no script that places parts, no picture made outside the app shown as progress. A gap is left open and named.
- Picture first, then a few plain lines, no code words. Send the Stroom file with each building. Say plainly what still fails.
- Never push `main`: that publishes the site. Commit and push only when the owner says so.
- One way for each job, ten times easier than Revit or SketchUp. General rules, not a repair for one building.
- Client and reference photos stay out of the repo.
- Never stop programs by name or pattern, only the exact process that was started.

## What is in this branch
Dormers, flat roofs with parapets and a fall, one slope, butterfly, round roofs at any size tried, a remark on plain shapes that stand in for real parts (`src/standin.js`), and the repairs of three test rounds. The table of every roof kind is in ROOFS.md 1.7.

## Next, in this order
Done here: a roof covers only what no floor covers (ROOFS.md 9c, tests SH117 to SH120), and versions 1 and 2 of the owner's benchmark house, drawn with mouse and keyboard. Its sizes are read from a photo and are estimates. Version 2 has the windows in even groups, a double front door, a stair and its guard. Openings are kept apart by height as well as along the wall (`openings.js`, `stretches`; test OP01), so a door goes in under high windows. The house file is with the owner, not in the repo.

Version 3 of the house has its eight porch posts (estimated 9½ in square).

1. What the house still lacks because there is no tool: folding doors, chimney, wall materials, sloping ground with steps.
2. One long lintel over a group of windows. A lintel belongs to one opening today, and the piers in a group are too narrow for one each. Check says once that 24 windows of the house have none.
3. Check says nothing about a stair opening upstairs with no guard round it. In version 2 of the house the guard was drawn by hand; it should be told, and be one press to add.
4. The other open faults in ROOFS.md 9c.

## Other branches
- `stairs/sculpted-benchmark`: stairs, in a cloud session. To be joined with this branch once both are finished. A trial on 23 December showed conflicts in app.js, built.js, edit.js, studio/card.js, studio/find.js, studio/studio.css, studio/studio.js and tests/studio/run.py. Its own report names 21 older tests that fail on its machine: check these first.
- `claude/confident-lamport-sayv9h`: columns, beams and "Will it stand?", made in a cloud session, joined here at e2a3f7e. Anything it adds later is not in this branch.

## Tests
`tests/studio/run.py` and `tests/e2e/run.py` take test ids, so a suite can be split into parts that run at once, each with its own SHOTS folder. Also open `tests-shapes.html` and `tests-walls.html`.
