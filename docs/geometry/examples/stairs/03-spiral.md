# 03. A steel spiral round a pole

About 6 ft across, oak treads with nothing between them, one board of steel round the outside and one slender rail, in a room of 10 ft.

**All sizes are test choices. This is not a real building, and no engineer has looked at it.** Everything was drawn with the pointer and typed values in the visible app, by `tests/bench/stairs_three.py 03`, which draws it again from nothing.

| Part | Size |
| --- | --- |
| Room | 10 × 10 ft to the middle of its walls, walls 6 in, storey 10 ft, two levels, a door 30 in |
| Stair | 16 risers of 7 1/2 in, turning once round (360°), 32 in wide, treads 8 in on the line walked and 1 1/2 in thick; about 6 ft across with its board |
| Make | a pole 6 1/4 in across, cut from the solids and up to the guard; a board of steel 1 1/4 in thick at the outside; no risers |
| Handrail | round, steel, 1 1/4 in, 36 in high, a thin post on each tread, ends turned down |
| Above | the floor itself stays in the quarter where one steps off, over the first three steps, with 85 1/2 in of headroom under it; a low wall 42 in high along its open edge and round the opening |

## What the hands did

| | Clicks | Drags | Values typed | Other keys | Words picked in a list |
| --- | --- | --- | --- | --- | --- |
| Stair | 28 | 0 | 5 | 3 | 3 |
| Room, door, guard | 54 | 0 | 6 | 20 | 0 |

Counted in the page as the pointer and the keys arrive. A knob is set by a double-click on its number, and that is counted as two clicks. A word in a list is one click (in the count) and the word typed. Turns of the wheel are not counted. Values typed for the stair: 32, 8, 360 right, 1.25, 8. For the room: 6, 30, 100, 104, 100, 104.

For scale only: [STAIRS-FACTS.md](../../STAIRS-FACTS.md), section 7, estimates about 160 clicks in Revit (120 to 220) and about 340 in SketchUp (200 to 450). Those are estimates, not recordings, and they are for the curved sculpted stair of example 01, not for this one. This stair would take fewer there too.

The stair is drawn as a short straight one with two clicks, then told to turn: "Run 1 turns", 360 right. The pole comes by itself, and so does the floor to step off on: the opening above is only as long as a person below needs it.

## What the checks said

- The app's own check, with its clash check: nothing on either level, no red and no advice.
- With the code checks on, which are advice: treads 6.3 in deep where a spiral stair needs 6.75, 12.8 in open under the handrail, 6 in open between the treads, risers over 7 in, a wall upstairs in the landing at the top, and no way from the front door to the foot.
- Saved, opened again on an empty table: every level and all 37 parts of the stair the same, and the check still says nothing.
- IFC, read by IfcOpenShell: valid, 21 closed solids for 37 parts, volume off by less than one part in a million. The kind of stair: `SPIRAL_STAIR`; IfcStairFlight SPIRAL, IfcMember STRINGER, IfcMember POST, IfcMember MEMBER, IfcRailing HANDRAIL.
- The check does not look at shapes one draws oneself. There are none here.

## Left out

- **Arms of steel under the treads.** The treads run from the pole to the board.
- **A comfortable stair.** It is as tight as asked. Whether a stair like this is allowed depends on the place and the use.

## Pictures

`3d`, `3d-above`, `3d-floors` (the landing upstairs), `plan`, `section` (through the pole), `detail` (the stair unrolled), and the file itself, `03-spiral.stroom.json`. The plan and the section are the app's window with only the drawing left on it (its own key `\`), in the saved file opened again, at two pixels to a point. The 3D views and the detail are the app's own saved pictures, cut to what is drawn and made smaller. The view has no perspective, so the picture from eye height is a low view from outside; the open front is there to look in.
