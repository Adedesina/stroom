# Changelog

## v0.7 · 2026-12-17 · editor baseline
- One inference engine for every tool that places a point. It snaps to wall ends, midpoints, crossings and curve centres; draws square or parallel to any straight wall; lines up with points you rest the pointer on (a small plus marks them, dashed guides run through them); keeps equal lengths; and lands exactly where a direction meets a guide or a wall. Tolerances are screen pixels, so it feels the same at every zoom.
- Type while drawing: a length, then Enter (12, 12'6, 150", 3.2m; 10<45 adds an angle). Shift locks the direction, Alt turns snapping off for a free point.
- Selection works like a drafting tool: Shift+click adds or removes, drag on empty floor for a box (rightward = wholly inside, leftward = touching), Tab cycles overlapping things, Cmd+A selects all, Esc clears. The select tool no longer draws walls (draw wall to wall to split a room).
- A door is picked by its opening, its leaf or its swing (a click on the swing selects without flipping); a window by its symbol. Thin things get a few pixels of reach, big things don't grow.
- Every element has the same operations: move (drag, arrows, or a typed distance while dragging), turn, mirror (M), duplicate (Cmd+D), copy and paste, group (Cmd+G), lock (L), hide furniture and doors (H), delete, undo and redo. Several things move, turn and mirror together; walls joined to them stretch to follow.
- Walls: split (S), extend and trim to the next wall (E, Shift+E), parallel offset by a typed distance (O), exact length and angle, and a new thickness that keeps the centre line or either face.
- Doors and windows: placed by typed distance from either jamb, duplicated to the next free spot, mirrored (a door's hinge), glass door leaves. An angled or curved wall moved whole carries its openings.
- Glazing: any wall can be a glass partition (framed or frameless, down to 1/4 in) or a curtain wall (mullion spacing, mullion size, transoms). Glass bounds rooms, hosts doors, lets sight and sun through, gives daylight on the outside, and shows its area and panel count. A small room entered through a glass door (a shower) counts as part of the room it opens into.
- Furniture: typed position, custom width and depth, mirror, back onto the nearest wall.
- Esc cancels any drag or drawing and puts the model back; using a field in the inspector no longer keeps the keyboard from the plan.
- Touch: tap, drag, draw, and pinch or two-finger pan on a touch screen.
- Tests: tests/e2e/run.py drives the app in Chrome with a real pointer, keys and touch (32 tests: the brief's 30 acceptance tests, the earlier test pages, performance). Audit and results: docs/editor/.

## v0.6 · 2026-12-17 · real sites
- No more template building. Every project starts on a real site: find the lot first, then draw the building on it. The made-up test shell and the sample layout are gone from the app (they remain only in the labelled test pages).
- The walls you draw are the building: rooms are what they enclose, outside is outside, and a door in an outside wall is the entry. A window in an outside wall gives its room a window, daylight and sun.
- New check: a wall that crosses the lot line (faces included) is a problem.
- Plans saved inside the old test shell are left untouched in the browser; a site found there is carried over.
- Type an address, a parcel ID or "lat, lon" in the new Site panel. Stroom finds the lot and draws everything around it: neighbouring parcels, buildings at their real heights, streets, sidewalks and pavement, in plan and in 3D.
- Every height says where it came from (measured by the county, counted storeys, tagged, or assumed). Assumed ones are dashed in plan and see-through in 3D. Hover a building to read it.
- Parcels from Franklin County (Columbus) and Hamilton County (Cincinnati), Ohio. Anywhere else in the world: buildings and streets from OpenStreetMap, without a lot line.
- Data from different sources is normalised into one format: county field names, misspelt layer names, OpenStreetMap tags and units all become the same terms. Where a county maps real pavement, sidewalks and parking, those are drawn instead of estimated street widths.
- An existing building on the lot is drawn dashed (to be replaced); one that crosses the lot line is split at it.
- Move the unit on the lot by dragging, pick another lot by clicking it, turn the unit to any direction. The sun uses the site's real latitude and time zone.
- The plan sits on the lot; drag it with "Move the plan" and turn it with "Turn the plan".
- The site is its own compartment with its own undo and redo, apart from the plan: the first step towards many people working on one building at once.
- 3D no longer clips when the neighbourhood is in view.
- New tests: tests-site.html (45 checks, including building on an open lot) and tests/test_sitekit.py. Sources and format: docs/site/FORMAT.md.

## v0.5 · 2026-12-17 · doors and windows on any wall, smooth curves
- Doors and windows go on any wall: straight, angled or curved. Each is placed by its distance along the wall, so the hole is cut square to the wall (on a curve the jambs point at its centre).
- Drag a door or window along its wall, or onto another wall. It snaps to the middle of the clear stretch and to 2 in steps, keeps 2 in from walls that join it and from other openings, and shows the distances to the nearest faces while you drag. Arrow keys nudge it 2 in.
- Windows on drawn walls: width, sill and head, and on a curve either curved glass or flat panes (36 in at most each). Alt + double-click a wall, or "Add window".
- Doors and windows stay where they are in the room when their wall is stretched, turned or curved, and move with a wall that slides.
- Curves without kinks. The arc tool started from a wall's end leaves tangent to it; the curve handle snaps to tangent and says so. Click, click, click chains walls (Esc, Enter or a double-click ends); press A mid-chain for a tangent arc, W for straight again.
- Round a corner: select a wall and drag the small circle inside its corner. Both walls are trimmed and joined by an arc tangent to both, and it stops short of any door or window.
- Pressing a wall's end with the select tool always stretches it (a shared end moves the corner); a label by the cursor says what pressing will do.
- Rooms closed by curved and angled walls are found correctly, and doors in them connect the rooms. Windows let sight and sun through.
- The lenses wrap between the side panels in a narrow window instead of sliding under them.
- Plans saved before this version open unchanged (old doors are read in the new form). 47 new checks in tests-walls.html (W16–W23).

## v0.4 · 2026-12-17 · walls that join themselves
- Walls join on their own while you draw: an L at a corner, a T where a wall meets another, an X where two cross, at any angle, on curves, and between walls of different thickness. No gaps, no overlaps, no lines inside the poché.
- New wall and arc tools (W, A). Ends snap to other walls' ends and faces, to 15° angles and to the grid, and the junction shows as you draw.
- A selected wall has handles: drag an end to stretch or turn it, the diamond to curve it, the middle to move it. Joined walls follow.
- Each wall has its own thickness, height and curve, and each end can be set to auto, mitre, butt or off (kept apart).
- 3D is built from the same joined outlines as the plan, so the two always match, and each wall stands at its own height.
- Redo (Cmd+Shift+Z).
- Joining is built on Clipper2, an established geometry library; 15 automated tests (tests-walls.html) check every kind of junction with exact numbers.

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
