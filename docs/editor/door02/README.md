# DOOR-02: does a reference to a removed opening end up on another one?

**Yes, and nothing is said.** Evidence only: no change to the app.

> **Fixed afterwards (2026-12-21, owner: "use new IDs").** An opening that comes to a row now has an ID of its own, by the number buttons and also when the row grows with its wall or its columns, which this evidence had not tried. Same scenarios on the changed app: the chair stays alone on all three fronts and with windows, undo and redo exact, 3 asked for gives 3. Tests: EL34, EL35, two unit checks; EL26 now expects one new ID. Browser tests 162 of 164 (TF04, TF05 need the network), unit pages 58, 164, 47, 218 saved plans replay the same, 37 earlier benchmark results the same but for IDs. **Left as it was:** a window changed by itself that goes because the *wall* got shorter comes back with its own size when the wall grows, under a new ID; by the number buttons it comes back plain.

![Whose chair is it](whose-chair.png)

When a row gets fewer openings, one goes, but a group still holds its ID. When the row grows again, the same ID is given to a new opening, wherever that one stands. The group, and the permanent ID in the IFC file, then point at an entrance nobody chose.

## What was done, with the mouse and keyboard

Repeat to 3; change the middle door by itself; group a chair with the copy that will go; 2 in the row; undo and redo; save, open again; 3 again, picked from another entrance; click the chair; lock; delete; undo and redo all the way; turn the new door; save, open again; 4. The step to 2 and the second step to 3 were first previewed and cancelled.

| Front (test data) | Removed ID, middle | Same ID after 3 again | Chair clicked, then Delete |
|---|---|---|---|
| The first failure: arch in a wall at 20° | `recc5ev-2`, 500 in | **300 in** | takes that other entrance too |
| Rectangle, front drawn right to left, two windows of its own | `ro6yu0c-2`, 601.5 in | **360 in** | the same |
| Off centre, a wall stands in the first one | `rg964dq-2`, 401.5 in | **240 in** | the same |

L (lock) after clicking the chair locks the other entrance as well. The windows of their own never moved, and the wall was the same throughout.

**True undo is right.** Undo brings the removed entrance back in its own place with its own ID, exactly; redo too, also after saving and opening. Cancel changes nothing. So the same ID means "the same one, back" after undo, but "another one" after asking for 3 again.

## The IFC, read with IfcOpenShell

The permanent ID (GlobalId) is made from the Stroom ID, so it does the same: on the slanted wall `1irxMovWf…` is at 500 in, then not in the file, then at 300 in. The same on the other two. A program that keeps notes by that ID would show them on the wrong opening. (That is what follows from the ID; no such program was tried.) IDs within each file are unique. The entrance doors themselves are still not in the file: 0 in every one. If they were added now, they would take on this fault.

## What an opening had of its own

- **Row of entrances**: one changed by itself is never dropped, so no changes come back on another. New ones start plain.
- **Ordinary row of windows**: the last one, changed by itself (width, sill, place), goes at 4 to 3 **without a question**, and back at 4 a new one has its ID and its changes. Here it stands in the same place, so it may be what you want. At 5 it did not come back.
- **One deleted by hand**: 3 entrances, one deleted, 2, then **3 asked for: 2 come**. The new one takes the deleted one's number and is left out with it. The card says "3 of 3 clear" and "2 entrances". 4 asked for: 3 come.

## Reused IDs against fresh ones

A comparison copy, not the app ([patch](data/fresh-ids-prototype.patch), about 15 lines): an opening that was not standing gets an ID of its own, through the names a row can already hold. No new field.

| | Today | Fresh IDs |
|---|---|---|
| Group with the removed one, 3 fronts | moves to another entrance | chair alone, 3 of 3 |
| IFC ID of the removed one | comes back on another | does not come back |
| True undo and redo | exact | exact |
| 3 asked for after one was deleted | 2 | 3 |
| Places, sizes, doors, at every step | | the same, but for the step where Delete takes an extra entrance today |
| Plans saved by one, replayed by the other | | 20 of 20 the same |
| Browser tests, of 162 | 160 | 159 |

**What fresh IDs break**: EL26. It says that 6, then 5, then 6 again is *the same row*, IDs included. That promise and safe references cannot both hold: Stroom cannot tell "put it back" from "add one" by the number alone. With fresh IDs, undo is the way back, and changes made to a dropped window do not return with the number.

## Tests

App: 160 of 162 browser tests (TF04, TF05 need the network); unit pages 56, 164, 47; DOOR-01 slanted, storefront and blocked runs as before. Comparison copy: the same, less EL26, and the DOOR-01 runs with Sediment (10, 8, 10) give the same places. Older benchmarks were not run again on the app: its code is the same, byte for byte, as when they last passed.

## Supported, and limits

- Shown for: rows of entrances and of windows, evenly spaced or in chosen places, straight walls at an angle and drawn either way.
- Not tried: rows between columns, curved walls, two branches of one drawing that each grow the row, an opening through two levels.
- A chair in a group stands for any reference. Groups and the IFC ID are the two found that outlive an opening. The open selection was not tested apart from that.
- The patch is a proof, not ready to ship: it has no tests of its own, and the name it gives stays in the row after the opening goes.

## Risks, and the next issue

Today: a delete, lock or move of a group can hit an entrance nobody picked. Undo repairs it, if it is noticed. **Next: decide what a number going down and up again means, then fix the ID before any entrance door goes into the IFC.**

Raw: [tables](data/tables.md), `data/*.ids.json`, `data/ifc-*.json`. Run it: `tests/bench/door02.py`, `tests/bench/door02_ifc.py`.
