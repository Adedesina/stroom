# 04. A half turn in stone and plaster

Two flights and a half landing between thick white side walls with soft tops and round ends, dark stone steps, a smooth underside, a steel handrail on brackets at both sides and hidden light along the steps.

**All sizes are test choices. This is not a real building, and no engineer has looked at it.** Everything was drawn with the pointer and typed values in the visible app, by `tests/bench/stairs_three.py 04`, which draws it again from nothing.

| Part | Size |
| --- | --- |
| Hall | 18 × 20 ft to the middle of its walls, walls 8 in, storey 10 ft, two levels, a door 36 in |
| Stair | 16 risers of 7 1/2 in in two flights, treads 12 in, 44 in wide, one landing over both flights |
| Make | concrete slab 8 in under the steps; stone treads 1 1/4 in with a nosing of 1 in, risers 3/4 in with a shadow gap of 1/2 in |
| Side walls | plaster, 8 in thick, 38 in high, going on past the first step (44 in set for the foot), 11 in thick at the round end |
| Handrails | round, steel, 1 1/2 in, 36 in high, on brackets 36 in apart, ends turned to the wall |
| Light | a strip 1/2 in wide, 2700 K, at both sides |
| Above | the floor opened by the stair itself, a low wall 42 in high round the opening. Where it meets the stair, the side walls rise to its height by themselves |

## What the hands did

| | Clicks | Drags | Values typed | Other keys | Words picked in a list |
| --- | --- | --- | --- | --- | --- |
| Stair | 24 | 0 | 3 | 2 | 2 |
| Hall, door, open front, guard | 51 | 0 | 6 | 20 | 0 |

Counted in the page as the pointer and the keys arrive. A knob is set by a double-click on its number, and that is counted as two clicks. A word in a list is one click (in the count) and the word typed. Turns of the wheel are not counted. Values typed for the stair: 44, 12, 44. For the room: 8, 36, 168, 104, 168, 104.

For scale only: [STAIRS-FACTS.md](../../STAIRS-FACTS.md), section 7, estimates about 160 clicks in Revit (120 to 220) and about 340 in SketchUp (200 to 450). Those are estimates, not recordings, and they are for the curved sculpted stair of example 01, not for this one. This stair would take fewer there too.

The stair itself, with its landing, its walls and its light, is four clicks on the plan and the choices before them. The rest is for the handrails.

## What the checks said

- The app's own check, with its clash check: nothing on either level, no red and no advice.
- With the code checks on, which are advice: risers over 7 in, and 19 ft of the opening upstairs with no guard.
- Saved, opened again on an empty table: every level and all 60 parts of the stair the same, and the check still says nothing.
- IFC, read by IfcOpenShell: valid, 43 closed solids for 60 parts, volume off by less than one part in a million. The kind of stair: `HALF_TURN_STAIR`; IfcStairFlight STRAIGHT, IfcSlab LANDING, IfcRailing GUARDRAIL, IfcRailing HANDRAIL, IfcLightFixture NOTDEFINED.

## Left out

- **A stepped underside.** The smooth one was chosen; the card also has Stepped.
- **A guard as thick as the side walls.** The low wall is 2 in thick and square on top; it does not have their soft edge.
- **The light on the walls.** The strip glows on the steps next to it; the app does not work out how it lights the room.
- **A floor above that ends with the same soft edge as the walls.** The edge of a floor is square.

## Pictures

`3d`, `3d-above`, `3d-floors` (both floors), `plan`, `section` (through the upper flight), `detail`, and the file itself, `04-half-turn.stroom.json`. The plan and the section are the app's window with only the drawing left on it (its own key `\`), in the saved file opened again, at two pixels to a point. The 3D views and the detail are the app's own saved pictures, cut to what is drawn and made smaller. The view has no perspective, so the picture from eye height is a low view from outside; the open front is there to look in.
