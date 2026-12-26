# 02. A straight house stair

Oak treads between two painted boards, painted risers, an oval oak handrail on posts with its ends turned down, along the wall of a small two-storey hall.

**All sizes are test choices. This is not a real building, and no engineer has looked at it.** Everything was drawn with the pointer and typed values in the visible app, by `tests/bench/stairs_three.py 02`, which draws it again from nothing.

| Part | Size |
| --- | --- |
| Hall | 20 × 11 ft to the middle of its walls, walls 6 in, storey 10 ft, two levels, a door 36 in and a window 48 in |
| Stair | 16 risers of 7 1/2 in, 15 treads of 10 in, 40 in wide, 12 ft 6 in long |
| Make | boards 1 1/4 in thick and 14 in high, painted; treads of wood 1 1/8 in with a round nosing of 1 in, let 3/8 in into the boards; risers 3/4 in, painted |
| Handrail | oval, 2 1/4 × 1 1/2 in, wood, 36 in high, a post 15/16 in on each tread, ends turned down |
| Above | the floor opened by the stair itself, a low wall 42 in high round the opening |

## What the hands did

| | Clicks | Drags | Values typed | Other keys | Words picked in a list |
| --- | --- | --- | --- | --- | --- |
| Stair | 36 | 0 | 8 | 3 | 6 |
| Hall, door, window, guard | 57 | 0 | 9 | 17 | 0 |

Counted in the page as the pointer and the keys arrive. A knob is set by a double-click on its number, and that is counted as two clicks. A word in a list is one click (in the count) and the word typed. Turns of the wheel are not counted. Values typed for the stair: 40, 12'6, 1.125, 0.75, 0.5, 2.25, 1.5, 10. For the room: 6, 36, 48, 24, 84, 168, 104, 168, 104.

For scale only: [STAIRS-FACTS.md](../../STAIRS-FACTS.md), section 7, estimates about 160 clicks in Revit (120 to 220) and about 340 in SketchUp (200 to 450). Those are estimates, not recordings, and they are for the curved sculpted stair of example 01, not for this one. This stair would take fewer there too.

The first click near the wall stands the stair against it; the second place is typed as a length (12'6). Most of the other clicks are for the handrail and the thicknesses, not for the stair.

## What the checks said

- The app's own check, with its clash check: nothing on either level, no red and no advice.
- With the code checks on, which are advice: 9 in open under the handrail (posts 5 in apart close it), risers over 7 in, and a wall upstairs in the landing at the top.
- Saved, opened again on an empty table: every level and all 53 parts of the stair the same, and the check still says nothing.
- IFC, read by IfcOpenShell: valid, 37 closed solids for 53 parts, volume off by less than one part in a million. The kind of stair: `STRAIGHT_RUN_STAIR`; IfcStairFlight STRAIGHT, IfcMember STRINGER, IfcMember MEMBER, IfcRailing HANDRAIL.

## Left out

- **A handrail at the wall.** There is one rail, at the open side.
- **A newel post, and two or three balusters to a tread.** The posts here stand one to a tread, about 10 in apart: too wide for a house with children. The app now says so with the code checks on, and sets them as close as one asks (Apart). This example was drawn before that and is left as it was.
- **The rail going on over the guard upstairs.** The guard is a low wall, not a railing like that of the stair.
- **Oak as a word.** The material is called Wood.

## Pictures

`inside` (the app's Stand inside), `3d`, `3d-above`, `3d-hall` (both floors), `plan`, `section` (through the stair), `detail`, and the file itself, `02-house-stair.stroom.json`. The plan and the section are the app's window with only the drawing left on it (its own key `\`), in the saved file opened again, at two pixels to a point. The 3D views and the detail are the app's own saved pictures, cut to what is drawn and made smaller. The view has no perspective, so the picture from eye height is a low view from outside; the open front is there to look in. At this size the outline of the posts is as wide as they are, so they look grey; they are of wood.
