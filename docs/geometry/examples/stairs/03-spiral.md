# 03. A steel spiral round a pole

About 5 ft across, oak treads with nothing between them, one board of steel round the outside and one slender rail, in a room of 10 ft.

**All sizes are test choices. This is not a real building, and no engineer has looked at it.** Everything was drawn with the pointer and typed values in the visible app, by `tests/bench/stairs_three.py 03`, which draws it again from nothing.

| Part | Size |
| --- | --- |
| Room | 10 × 10 ft to the middle of its walls, walls 6 in, storey 10 ft, two levels, a door 30 in |
| Stair | 16 risers of 7 1/2 in, turning 390°, 29 in wide, treads 8 in on the line walked and 1 1/2 in thick; about 5 ft 7 in across with its board |
| Make | a pole 6 1/4 in across, cut from the solids and up to the guard; a board of steel 1 1/4 in thick at the outside; no risers |
| Handrail | round, steel, 1 1/4 in, 36 in high, a thin post on each tread, ends turned down |
| Above | a landing of 1/2 in plate in the last quarter, a plate 1 in thick and 36 in high along its open edge, a low wall 42 in high round the rest |

## What the hands did

| | Clicks | Drags | Values typed | Other keys | Words picked in a list |
| --- | --- | --- | --- | --- | --- |
| Stair | 43 | 0 | 7 | 13 | 3 |
| Room, door, guard | 50 | 0 | 6 | 19 | 0 |

Counted in the page as the pointer and the keys arrive. A knob is set by a double-click on its number, and that is counted as two clicks. A word in a list is one click (in the count) and the word typed. Turns of the wheel are not counted. Values typed for the stair: 29, 8, 390 right, 1.25, 8, 0.5in, 36in. For the room: 6, 30, 100, 104, 100, 104.

For scale only: [STAIRS-FACTS.md](../../STAIRS-FACTS.md), section 7, estimates about 160 clicks in Revit (120 to 220) and about 340 in SketchUp (200 to 450). Those are estimates, not recordings, and they are for the curved sculpted stair of example 01, not for this one. This stair would take fewer there too.

The stair is drawn as a short straight one with two clicks, then told to turn: "Run 1 turns", 390 right. The pole comes by itself. The landing and the plate along its edge are drawn with the Shape tool and are counted with the stair.

## What the checks said

- The app's own check, with its clash check: nothing on either level, no red and no advice.
- Saved, opened again on an empty table: every level and all 37 parts of the stair the same, and the check still says nothing.
- IFC, read by IfcOpenShell: valid, 21 closed solids for 37 parts, volume off by less than one part in a million. The kind of stair: `SPIRAL_STAIR`; IfcStairFlight SPIRAL, IfcMember STRINGER, IfcMember POST, IfcMember MEMBER, IfcRailing HANDRAIL.
- The check does not look at shapes one draws oneself. A first landing plate, a plain rectangle, had the last post go through it and nothing was said. The plate here was drawn to the edge of the top step, clear of post and pole by the measured boxes of those parts.

## Left out

- **An opening that leaves the landing standing.** A stair that turns more than once opens the floor over its whole circle, also where one steps off. The landing plate was drawn for that reason. It lies on the floor, so there is a lip of 1/2 in.
- **Arms of steel under the treads.** The treads run from the pole to the board.
- **Steel on the plates.** Shapes are plain here.
- **A comfortable stair.** It is as tight as asked. Whether a stair like this is allowed depends on the place and the use.

## Pictures

`3d`, `3d-above`, `3d-floors` (the landing upstairs), `plan`, `section` (through the pole), `detail` (the stair unrolled), and the file itself, `03-spiral.stroom.json`. The plan and the section are the app's window with only the drawing left on it (its own key `\`), in the saved file opened again, at two pixels to a point. The 3D views and the detail are the app's own saved pictures, cut to what is drawn and made smaller. The view has no perspective, so the picture from eye height is a low view from outside; the open front is there to look in.
