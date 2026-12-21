# DOOR-01: repeating an entrance gives whole entrances

![Before and after: plan and 3D](before-after.png)

**Fault.** An entrance repeated to 3 gave 3 openings and 1 door. **Cause.** `rowFrom` (`src/rows.js`) wrote the door down as something only the first opening had. **Fix.** The door now belongs to the row, so every opening has one from the start, and each can still be changed by itself. No new kind of edit, no new field, nothing about any one project.

## Shown with the mouse and keyboard, on copies

Every step: preview, Cancel, the same again, Use this, undo, redo, save, reopen in a new window; the next step is made there. Ids and walls of every opening after every step: [data/tables.md](data/tables.md).

| Front | Steps | Entrances with a door |
|---|---|---|
| The first failure: one entrance; here an arch in a wall drawn at 20° | 1, 3, 2, 3, one changed by itself, 2, 4 | 1, 3, 2, 3, 3, 2, 4 |
| Storefront with its own row of windows | doors to 3; windows 4 to 3; one door changed; windows to 4; doors to 2 | 3, 3, 3, 3, 2 |
| A wall standing in the entrance, off centre | to 3; the wall dragged into another one; 3 again; 9 | 3, 3, 3, 9 |
| Sediment, High Street row | 10, 8, 10 | 2, 2, 2 |

In all 17 steps the preview was what was kept (where a step has one); cancel, undo, redo and reopen were exact; no id appeared twice; openings outside the edited row did not change. Sediment gives the same result as the code before this, digit for digit: its row is not a row of entrances, it has two in it.

![1, 3, 2, 3](steps.png)
![Blocked](blocked.png)
![Sediment](sediment.png)

## What it does

- **Copies**: same door width, height and way of opening, centred in the opening as the first is, on the same wall, each with its own id. The first keeps its id.
- **Fewer**: ids that stay are kept. An entrance changed by itself is never the one that goes; if there is no room for all of those, it refuses and changes nothing.
- **Asked first**: an entrance going, one that was changed by itself changing places, or doors getting smaller because the openings do. The card says so before that. "Leave it as it was" writes nothing.
- **Refused**: an entrance in the exact middle asked to become 2: not clear which one it would be.

## The IFC, opened again with another program (IfcOpenShell)

| File, after | Openings in Stroom | Holes in the file | Entrances | **Doors for them in the file** |
|---|---|---|---|---|
| Slanted wall | 4 | 4 | 4 | **0** |
| Storefront | 6 | 6 | 2 | **0** |
| Blocked | 9 | 9 | 9 | **0** |
| Sediment L1 / L2 | 20 / 20 | 20 / 20 | 2 / 2 | **0 / 0** |

The holes are in the right walls, spacing within 0.001 in. **No entrance door reaches the file**, before or after this change. The export window says so. Ordinary Door-tool doors do (12 and 10 in Sediment).

## Tests

- Browser tests: 162, of which 160 pass. TF04 and TF05 need the network. M01 timed out once in the full run and passed by itself, with the old code too. New: EL33. Unit pages: 56, 164 and 47, all pass.
- Older plans: 198 of 198 replay the same in the old and new code. A row saved before this keeps its one door.
- Earlier benchmarks give the same as before, except those that repeat a lone entrance (`single-n2`, `single-n3`, DETAIL-01 `block`), which now have a door in each. With five browsers at once, 10 Sediment runs stopped on a 3-second click limit; run again three at a time, on the same code, all 10 finished.
- **Two old tests were changed**, because they described the fault: EL23 and EL32 expected one door after repeating. They now expect one in each, and EL32 the question before one goes.

## Limits

- Works for: an opening with glass and a door in it ("Make it an entrance"), flat or arched, straight walls at any angle, even or chosen places. Between columns and in curved walls it is the same code but was not tried here.
- A row with only some entrances in it (Sediment) does not get more of them when the number goes up. Which of the new ones would be entrances is a design choice.
- The hinge side cannot be chosen for a door in an opening; all are the same. Over 4 ft it is a pair.
- Doors drawn with the Door tool cannot be repeated as a row; Cmd+D copies one. Cmd+D on an entrance copies its door too (tried on two fronts).
- An entrance that comes back (3, 2, 3) gets the same id again, with the row's door.
- A door that gets smaller in a narrow opening keeps its written size and is drawn as large as fits.
- "Clear" still allows an opening to touch the next one, as in the storefront above.

## Against a workflow already written down here

No manual is on this computer, and nothing was looked up. From [repeat/README.md](../repeat/README.md): Revit arrays by spacing or total length and the number can be changed later; Archicad distributes between two end elements. Stroom also tells apart what stands in the way and asks before a door goes. What it gives up: one opening width for the whole row, and no door types to swap in one go.

## Risk, and what is next

Plans saved with these rows open in the code from before this too: every door is there and drawn, and it asks before one goes (tried on 4 files). The pairing of openings when a number changes is the part touched most; rows that are not made from an entrance go the same way through it as before. **Next: put the entrance doors in the IFC**, with their size, the way they open and their opening.

Run it: `OUT=folder python tests/bench/door01.py draw|run slant|shop|block`, `run hotel`; then `tests/bench/door01_ifc.py`.
