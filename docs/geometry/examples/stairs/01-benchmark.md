# 01. The benchmark: a sweeping stair round a planted bed

The stair of [STAIRS.md](../../STAIRS.md), section 10. It turns up round a bed to a gallery with a free opening. Two thick white walls hold it: the inner one runs on over the floor round the bed, the outer one comes down in a long curve and ends round and thick. Everything was drawn with the pointer and typed values in the visible app, by `tests/bench/stairs_benchmark.py`, which draws it again from nothing.

**All sizes are test choices. This is not a real building, and no engineer has looked at it.**

| Part | Size |
| --- | --- |
| Room | 39 × 39 ft to the middle of its walls, walls 8 in, storey 16 ft, two levels |
| Opening above | 757 sq ft, free curve through 15 points, low wall 6 in thick and 42 in high, a gap of 81.15 in where the stair arrives |
| Stair | 25 risers of 7.68 in, 24 treads of 13 in on the line walked, 60 in wide, opening to 100 in at the foot |
| Make | concrete slab 8 in under the steps, treads of marble 1.25 in, risers 0.75 in with a shadow gap |
| Inner wall | 9 in thick, 36 in high, 26 in at the foot, groove 0.75 in, steel lining towards the bed |
| Outer wall | 9 in thick, 36 in high; at the foot 30 in high, 17 in thick, and 30 in past the first step |
| Light | a hidden strip along both sides |
| Floor in front | a flat shape, 0.5 in thick |
| Bed | a planter 14 in high with a rim 4 in thick and a hollow 3 in deep |

## What the hands did

| | Clicks | Drags | Values typed | Other keys | Turns of the wheel |
| --- | --- | --- | --- | --- | --- |
| Stair | 48 | 11 | 17 | 3 | 0 |
| Room, gallery, floor and bed | 132 | 1 | 13 | 22 | 10 |

Two words picked by typing in open lists (Steel, Both sides) are not in the count. The floor in front takes most of the clicks: its edge follows the walls by hand. The bed is drawn once: its hollow is the same outline, offset by 4 in (O). Values for the stair: 60, 12, 82.5, 71.75, 63.875, 100, 85, 72, 9, 36, 26, 0.75, 9, 36, 30, 17, 30. For the rest: 8, 16', 6, 15', 36, 78, 42, 81.15, 19.46in, 0.5in, 14in, 4in, 3in.

The script reads places from the drawing to know where to point: the faces of the stair for the edge of the floor and the bed, and the place and width of the gap in the gallery wall. Someone drawing by hand would measure those.

## What the checks said

- The app's own check: nothing on either level, no red and no advice. As a control, with the gap in the gallery wall taken away the same check turns red.
- With the code checks on, which are advice: no handrail, risers over 7 in, two risers and a tread come to 28.3 in, and one flight climbs 16 ft where the code wants a landing. One tap puts all four right: [01-benchmark-to-code.md](01-benchmark-to-code.md).
- While it is drawn, the stair is told in red to run into the low wall of the gallery, until the gap in that wall is made.
- Saved, opened again on an empty table: every level and all 57 parts of the stair the same.
- IFC, read by IfcOpenShell: valid, 57 closed solids as in the app, volume off by less than one part in ten million; one curved flight, two guardrails, two lights.

## Left out

- **The tree.** The app has no plants.
- **The soft roll of the ceiling edge** at the opening. The edge of a floor is square.
- **Marble on the floor in front.** Shapes have no marble, so it is plain.

The door on the left and the open front are only there to get in and to look in.

## Pictures

`inside` (somebody standing in the room, eyes 5 ft 4 in up: the app's Stand inside, saved with its Save a picture), `inside-app` (the same with the app's panels), `3d`, `3d-below`, `3d-above` (the arrival at the gallery), `plan`, `plan-gallery`, `section` (through the bed, over the plan), `detail`, and the file itself, `01-benchmark.stroom.json`.
