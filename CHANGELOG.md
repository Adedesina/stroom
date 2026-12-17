# Changelog

## v0.3 · 2026-12-17 · the new editor
- The planner is rebuilt in the new design: the plan fills the screen and everything else floats on it. Lenses across the top, furniture on the left, the inspector (selection, ghost forks, branches) on the right, the story's steps along the bottom.
- The plan is drawn the way architects read it: solid black walls, two-line glazing, door swings, near-white rooms. Colour only where it means something: amber is sun, red breaks a rule, green is clear.
- A selected wall, door or piece gets a soft halo instead of turning blue.
- The front page keeps its dot-drawn plan; the editor draws walls as walls.

## v0.2 · 2026-12-16 · the occupant layer
- Named Stroom (working name: roomgraph).
- New front page: a plan drawn in dots builds itself (walls, a bed, the morning sun in the sleeper's eyes, the bed turned, clear) on a grey field. The updates page tells the story so far.
- North and location are part of the plan (versioned ops). Default location Columbus, Ohio; the shell stays a labelled test shell.
- Sun lens: direct sun on the floor at any hour on 21 Dec, 20 Mar and 21 Jun, through the windows, blocked by walls and tall furniture. "Play the day".
- Wake-up check: each bed knows the sleeper's face (sitting up) and gaze. Soft warning when the sun is in their eyes for 20+ min within an hour of waking; or, for someone who wants morning light, when the room gets none. Occupant rule, not code.
- Ghost forks can turn a piece and set its back to the wall, so they find "turn the bed" fixes.
- Stroom has its own website: a front page, the planner at /app, and this updates page, built by tools/build_site.py and hosted on its own link.
- Opening the planner from the front page is one smooth move: the big wordmark becomes the planner's small one.

## v0.1 (2026-12-16)

First working version:
- Grid walls, doors and live rooms.
- Furniture tagging.
- Clearance zones.
- Walking-body reach and squeeze spots.
- Five lenses.
- Feasible bands with "why is this wall here".
- Ghost forks.
- Op-log history with scrub, auto-fork, branch tree and sentence diff.
- 3D cutaway.
- JSON export and import.
- Test shell with a sample two-bedroom layout.

## Next

- Day in the life: several occupants on a timed morning, with a queue heatmap.
- Stamp-and-heal: drag a wet core from another branch onto the stack pin.
- Level 1 / Level 2 tracing paper, with ghost stacks and columns.
- Real parcel and setback envelope (site zoom level).
- Verify every rule value against the code text.
