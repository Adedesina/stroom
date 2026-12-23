# Handover: roofs, 23 December 2026

For the next session, on another computer. Branch `feat/dormers`, on top of `feat/shapes` (fbac739). Read `CLAUDE.md`, then `docs/geometry/ROOFS.md`.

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
1. ROOFS.md 9c, the first four of the open faults. A roof on a lower level must cover only what no higher floor covers. This gives the one-storey entrance of a two-storey house its flat roof, and the lower roof round an upper storey.
2. The owner's benchmark house: the main body by hand, from a photo the owner adds themself. Sizes that are read from the photo are marked as estimates. Leave gaps for what has no tool yet: porch columns, folding doors, stone chimney, wall materials, sloping ground.
3. The other open faults in ROOFS.md 9c.

## Other branches
- `stairs/sculpted-benchmark`: stairs, in a cloud session. To be joined with this branch once both are finished. A trial on 23 December showed conflicts in app.js, built.js, edit.js, studio/card.js, studio/find.js, studio/studio.css, studio/studio.js and tests/studio/run.py. Its own report names 21 older tests that fail on its machine: check these first.
- `structure/columns`: planned, for columns, beams and "Will it stand?". Look whether it exists before starting anything there.

## Tests
`tests/studio/run.py` and `tests/e2e/run.py` take test ids, so a suite can be split into parts that run at once, each with its own SHOTS folder. Also open `tests-shapes.html` and `tests-walls.html`.
