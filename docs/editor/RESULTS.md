# Editor baseline: results (17 Dec 2026, branch feat/editor-baseline)

Read with AUDIT.md (what was there before, root causes, architecture). Raw results: `results.json`, screenshots:
`shots/`. Run the tests again with `~/.venvs/stroom-e2e/bin/python tests/e2e/run.py` (Chrome, real pointer, keys
and touch), the walkthroughs with `tests/e2e/explore.py`.

## Acceptance tests (executed in Google Chrome, headless, through Playwright)

Every test sets up labelled test data through the app's own ops, then does the behaviour the way a person does:
pointer moves, presses, drags, keys, typed numbers, inspector fields, touch events.

| ID | Test | Result | Evidence |
|---|---|---|---|
| S01 | Rectangle away from the grid | pass | start placed off-grid with Alt; 3rd corner found by "perpendicular · aligned" to the first point; the 4th click closes on the start; every end meets the next exactly; 1 room |
| S02 | Perpendicular to an angled wall | pass | from the 30° wall's midpoint; label "Perpendicular"; cos(angle) 8e-9 (coordinates are kept to 1e-6 cells) |
| S03 | Align with an established point | pass | resting on a wall end acquires it; the dashed guide shows; the end lands on x = 10 exactly (kind "track") |
| S04 | Parallel walls at a distance | pass | select, O, type 7'6, Enter: 90.0000 in at both ends, ends square across |
| S05 | Snapping off | pass | Alt: the end is exactly the pointer (17.370000, 6.810000) |
| I01 | Click a door swing | pass | the door is selected and not flipped |
| I02 | Click a window symbol | pass | selected |
| I03 | Drag across empty space | pass | a selection box, no wall; the sofa wholly inside is selected |
| I04 | Select several elements | pass | sofa, wall, window, door with Shift; all stay highlighted |
| I05 | Overlapping objects | pass | wardrobe over a wall: first pick the wardrobe, Tab the wall, Tab the wardrobe |
| I06 | Drag a control point | pass | wall end follows the inference shown, the joined wall follows, no drawing starts, tool stays Select |
| I07 | Esc while drawing | pass | the preview goes, no wall; Esc in the middle of a furniture drag puts it back, no history step |
| I08 | Typed dimension + Enter | pass | 12'6 = 150.0000 in, then 8 = 96.0000 in, each along the pointer's inferred direction |
| O01 | Drag a door along its wall | pass | the door and its cut move together; the wall is solid where it was |
| O02 | Drag a window | pass | the old opening closes (solid wall at its old middle) |
| O03 | Rehost to another wall | pass | host rN to rE, valid, the new wall is cut |
| O04 | Move a curved host wall | pass | the curve moves (6, 6); the window keeps s = 14, stays valid and moves with it |
| O05 | Delete a door | pass | the wall is solid again where it was |
| F01 | R rotates furniture | pass | rot 0 to 1, centre unchanged (29, 17) |
| F02 | One-click flip | pass | one click on the door's opening flips it, as before |
| F03 | Duplicate and move | pass | Cmd+D, drag the copy away: independent id, original unchanged, copy has no problems |
| G01 | Straight joined to curved | pass | W then A mid-chain: tangent arc, overlap area 2e-14 sq cells (none) |
| G02 | Two curved walls | pass | shared end, overlap area 1e-14 |
| G03 | Glazed shower enclosure | pass | two walls drawn and switched to glass in the inspector, a glass door, a 1 in frame on one panel; glazing valid; rooms read "Bath" and "Shower" |
| G04 | Curtain wall | pass | mullions every 60 in, then 48 in (5 to 6); transoms at 36 and 84 in: 15 panels; 16 mullion and transom pieces in 3D |
| R01 | Undo and redo every command | pass | 14 commands (draw, move, rotate, mirror, duplicate, flip, move door, move window, split, offset, group, lock, glass, delete): undo restores the state exactly, redo restores the edit exactly |
| R02 | Save and reopen | pass | identical after reload: rehosted window, curtain wall, group |
| R03 | 2D and 3D | pass | edit in 2D, 3D shows it (moved furniture, curtain wall pieces) |
| R04 | Resize the viewport | pass | 1920×1080, 1440×900, 1280×720, 1120×700: every bar inside the window, none overlapping |
| R05 | Touch | pass | 1366×1024 touch screen: tap selects, one finger drags furniture, taps draw a wall, pinch zooms 12 to 35 px/cell |
| X01 | Earlier test pages | pass | tests.html, tests-walls.html (141), tests-site.html (45): no failures |
| X02 | Performance | pass | 481 walls: inference 0.2 ms per pointer position; drawing preview (solve + analyse + paint) 5 ms median per move |

### Added in v0.8 (same day): levels, slabs, the rotate grip, equal spacing, curved extend and trim

| ID | Test | Result | Evidence |
|---|---|---|---|
| L01 | Add a level above | pass | the + button: Level 2 at 120 in with the 4 outside walls and the window (no door, no inside wall); delete + undo on Level 2 leaves Level 1 untouched; the 01 button switches back |
| L02 | Extend a wall on any level | pass | Level 2's east wall dragged out 8 ft: its floor slab and the roof reach the new outside face (76⅜), the ground slab stays; 3 soft cantilever warnings; Level 1's west wall dragged out 5 ft: the slab between the levels grows to it too |
| L03 | Levels in 3D | pass | "Whole building": Level 1 walls top at 9 ft = the slab's underside, slab 9 to 10 ft, Level 2 walls 10 to 19 ft |
| L04 | Save and reopen | pass | levels, their walls and the level being edited are identical after a reload |
| T01 | Rotate grip | pass | live preview while dragging; Esc puts it back; a drag to about 90° lands on exactly 90° ("square to a wall") |
| T02 | Typed angle | pass | 30 typed while turning, Enter: the wall is at 30.000° about its middle |
| P01 | Equal spacing | pass | a chair dragged between two: 54 in either side, both gaps dimensioned while dragging |
| P02 | Space evenly | pass | three chairs at x 10, 20, 40: the middle one moves to 25, the ends stay |
| E01 | Extend a curved wall | pass | both free ends run on along the circle onto the wall at x = 100; radius and centre unchanged to 1e-4 cells |
| E02 | Trim a curved wall | pass | the short end past the wall is cut back onto it; the start stays |
| E03 | Straight onto curved | pass | the end lands 4e-7 cells off the curve |

R04 now also checks the level stack (three levels) for overlaps. All 43 pass (see `results.json` for the run).

## Entity lifecycle matrix

How each operation is done for each entity; "n/a" says why an operation does not fit.

| Operation | Wall (solid, glass, curtain) | Door | Window | Furniture | Selection of several / group |
|---|---|---|---|---|---|
| Create | W / A tool, drag or click-click, typed length | double-click a wall, "Add door" | Alt+double-click, "Add window" | drag or tap from the tray | n/a |
| Select | click (thickness + px), box, Tab | opening, leaf or swing | its symbol | footprint | Shift+click, box, Cmd+A, type filter, connected walls; a group selects whole |
| Move | drag body (square walls slide, others move whole), arrows, typed distance while dragging | drag along or across walls, arrows (2 in), typed distance from either jamb | same as door | drag, arrows, typed X / Y, typed distance while dragging | drag any member, arrows, typed X / Y |
| Rotate | ±15° buttons, R (90° about its middle), typed angle, drag an end | n/a: turns with its wall | n/a: turns with its wall | R (quarter turns, as before), Shift+R back | R (90°), typed angle |
| Resize | drag ends, typed length, thickness (centre or a face kept), height, curve | 24 / 30 / 32 / 36 in | width, sill, head | typed width and depth | n/a (no scaling of buildings) |
| Duplicate | Cmd+D (with its doors and windows), Cmd+C / Cmd+V at the pointer | Cmd+D to the next free spot on its wall | same | Cmd+D, copy and paste | Cmd+D, copy and paste |
| Mirror / flip | M / Shift+M | click flips (as before); M swaps the hinge | n/a: symmetric | M / Shift+M (left and right swap) | M / Shift+M about the selection's middle |
| Properties | type, thickness, height, curve, length, angle, joins, glazing | width, swing, hinge, leaf (solid or glass) | width, sill, head, glass | size, who uses it, wake time | type filter, group, lock |
| Delete | Delete, drag off the test shell | Delete | Delete | Delete | Delete |
| Snapping | inference engine (ends, mids, crossings, centres, guides, directions, grid) | to the middle of its stretch and 2 in steps | same | grid cells | the same inference as drawing |
| Undo / redo | yes | yes | yes | yes | yes, one step |
| Persistence | yes | yes (host and distance) | yes | yes | groups, locks and hides persist |
| Dependencies | joined walls stretch; openings follow; rooms recompute | regenerates with its host | same | clearance checks recompute | joined walls outside the selection stretch |
| Validation | lot line, joins, overlap free | invalid shown red with the reason | same | overlaps, clearances, swings | per element |
| Refused operation | a toast says why (locked, no room, split inside an opening, extend with nothing ahead) | "no room on this wall" | same | "no free spot" | "locked" |

Constraints: walls and windows can't be hidden, because they bound rooms (lock them instead); furniture turns in
quarter turns only (the clearance analysis is on a 6 in grid); extend and trim work on straight and curved walls (v0.8).

## Interaction states

`idle`, `hover`, `drawing`, `chain`, `box`, `drag:<what>` (end, mid, round, wall, opening, furniture, selection, site),
`pan`, `pinch`, plus a typed-number field. `ui.state` and `canvas[data-state]` name the state; the cursor follows it.
Rules held by the tests: the select tool never draws (I03); a handle press edits and starts nothing else (I06); Esc
cancels the uncommitted drawing or drag and restores the model (I07); Enter applies typed numbers (I08, S04); keys typed
into a field never reach the plan, and pressing the plan hands the keyboard back to it (R01 found this defect).

## Defects found as a newcomer (walkthroughs, `explore.py`)

| Project | What happened | Kind | Done |
|---|---|---|---|
| Rectangular house | 36 × 24 ft by typed lengths, an inside wall drawn wall to wall, doors and windows: correct, 2 rooms | works | |
| Angled plan | a 30° wing drawn with inferences and typed lengths: 6 walls, 2 rooms | works | |
| Curved outside walls | straight + tangent arcs; a window on the curve | works | |
| Furnished apartment | tray, R, back onto wall, duplicate, drag, mirror | works | |
| Bathroom with glass shower | the enclosure split the bath: the bath read "Half bath" and the shower "Closet" | foundational | fixed: a small room entered through a glass door belongs to the room it opens into ("Bath", "Shower") |
| Bathroom with glass shower | a 30 in door does not fit a 36 in shower front (2 in jambs each side, faces) | correct behaviour, explained by the toast | |
| Curtain-wall building | works, area and panel count shown | works | |
| Any | after using an inspector field, Delete, Esc and other keys did nothing until you clicked a field elsewhere | foundational | fixed |
| Any | the select tool's "swipe across a room to split it" drew walls in selection mode | foundational (I03) | replaced: draw wall to wall (it snaps square and closes on the wall) |
| Any | the on-screen key help grew over the furniture tray | foundational | fixed, and R04 now checks it |
| Multilevel | there is no way to add a level | feature (the next planned step: parcels, then levels) | built in v0.8: levels as compartments, slabs derived from the walls; stairs next |

## Rubric (0 to 5 from the evidence above)

| Criterion | Weight | Score | Why not higher |
|---|---:|---:|---|
| Geometric inference and precision | 20% | 4 | no equal-spacing inference for furniture or walls (openings centre in their stretch only); perpendicular and tangent inference to curved walls only through the arc tool and curve handle |
| Selection and hit-testing | 15% | 4 | walls and windows can't be hidden (by design, they bound rooms); door frames are not separate geometry; on touch there is no Shift, so adding to a selection needs the box |
| Universal editing and lifecycle | 20% | 4 | no rotate handle on the plan (keys and fields only); a group can't be scaled; furniture turns in quarter turns |
| Architectural geometry and dependencies | 15% | 4 | extend and trim are straight walls only; face-kept thickness changes are straight walls only; no levels |
| Interaction-state consistency | 10% | 4 | rotate and resize are commands, not pointer states with live previews |
| Reliability and regression prevention | 10% | 5 | 32 browser tests plus the 219 earlier checks, all passing |
| Desktop and mobile usability | 5% | 3 | phones are refused on purpose ("Stroom needs a computer", below 1100 px on touch); tablets in landscape work |
| Performance and responsiveness | 5% | 5 | 0.2 ms inference, 5 ms preview at 481 walls |
| **Weighted** | | **4.1 / 5 = 82%** | **below the brief's 90%** |

v0.8 closed four of the gaps named above: levels (multilevel structures), a rotate grip with a live preview,
equal-spacing inference for furniture, and extend and trim for curves. The scores above are the v0.7 audit's and
are left for the owner to re-score; what still holds a row below 5: no tangent or perpendicular inference to a curve
outside the arc tool, no scaling of a group, furniture in quarter turns, no stairs between levels yet, resize is a
command and not a pointer state, no touch "add to selection" toggle.

The mandatory tests all pass; the weighted score does not reach 90%. Closing the gap would take, in order of
payoff: levels (multilevel structures), a rotate grip with a live preview, equal-spacing inference, extend and trim
for curves, and a touch "add to selection" toggle.

## Known limitations

- Levels: no stairs yet, so an upper level says once that no stair reaches it; slabs have no openings yet.
- Equal spacing snaps furniture (whole 6 in cells: an exact centre between cells shows the 6 in difference); walls are spaced with "Space evenly", not while dragging.
- Furniture positions are whole 6 in cells and quarter turns (the clearance analysis is a 6 in grid).
- Walls and windows can be locked but not hidden.
- Face-kept thickness changes are for straight walls.
- A typed length in the chain uses the pointer's direction; if the pointer is over a panel, the last direction on the plan is used.
- Phones are refused by design; touch works on tablets in landscape and touch laptops.

## Not verified

- Real touch hardware (touch was emulated in Chrome through the DevTools protocol).
- Safari and Firefox (tests run in Chrome only).
- Plans with more than about 500 walls.
- Screen readers.
- The deployed site: nothing from this branch is published.
