# BAY-02: an entrance counts as a way in only through an opening that is cut

2026-12-20, on `feat/opening-editor`. All files are copies. The same real-mouse runs were made on the code before (`old/`) and after (`new/`) the fix.

## The fault

An entrance is a door set in a glazed opening. It counted as a way in whenever no wall's centre line crossed **the door itself**. It never asked whether
**its opening** was cut. When a wall crossed the opening beside the door, the opening was left solid. The room still counted as reachable, and the plan showed no mark.

## The fix (`src/analyze.js`, 2 places)

1. An entrance is a way through only if its host opening is cut. Otherwise it is marked "An entrance stands in an opening that is not cut: there is no way through it".
   The door keeps its id, size and place in the row. It works again as soon as the opening is cut again: undo, a different number, or moving the wall.
2. A wall whose side reaches into an entrance's door is now measured as for an ordinary door. This is the existing "A wall stands in a door: N of M in left" check, with 3 in allowed
   beside a jamb. Before, entrances skipped it.

Nothing is moved, deleted or blocked. Plan drawing, 3D and IFC do not change. Only access and the checks do.

## Results (Level 1; Level 2 has no doors in openings)

| Case | Change | Openings cut after | Entrance, before fix | Entrance, after fix | Room behind |
|---|---|---|---|---|---|
| BAY-01 case: 4 halls, entrance in opening 2 (`r6c27ua-1`) | 4 to 5 | 1 and 5 (2, 3, 4 not) | counted as a way in | **marked, not counted** | Hall 2 now has no way in (it had a false one) |
| Hotel copy with piers, High St `rzn5rx0` | 10 to 8 | none of 8 | `-4` counted, `-5` not | **both marked** | Lobby still has its ordinary doors, so no "no way in" |
| Hotel without piers | 10 to 8 | 6 of 8 (`-2`, `-5` not) | `-4` counted, `-5` not | `-4` counted (cut), `-5` marked | same |
| Clear span | 4 to 5 | all 5 | counted | counted, no mark | reachable |
| Partly blocked: openings run into the hall walls | 4 to 3 | none | not counted (its own door was crossed) | not counted, now also marked | no way in |
| Second, ordinary door into Hall 2 | 4 to 5 | as the BAY-01 case | counted | marked, not counted | Hall 2 keeps its way in through the ordinary door |
| Wall face in the opening, centre line outside (EL19) | wall added | cut | counted | counted | reachable |
| Wall face 6 in into the door itself (EL19) | wall added | cut | counted, no warning | counted, "66 of 72 in left" | reachable |

Door, opening and row IDs and counts were the same before and after, old and new: 0 or 1 ordinary door on the test buildings, 12 and 10 on the hotel. Full rows are in `old/` and `new/`.

## Undo, redo, save and reopen, IFC

In all 12 runs (6 cases, old and new), undo restored the "before" state exactly, redo the "after" state, a saved file reopened in an empty window the "after" state, and undo there the "before" state.
This covers rows, openings, doors, cuts, entrance states and marks on both levels. Picking the old number again on the changed row restored "before" in 5 of 6 cases. In the partly blocked case the old number is not offered once the row changes.
The IFC files exported from the interface were read back with IfcOpenShell. There were 0 disagreements with the project file, and the read-back was identical before and after the fix (`ifc-read-back.txt`). The doors inside openings are still not
written to the IFC, as before.

**Correction to BAY-01:** its "picking the old number again gives the same state" was measured right after an undo, so it picked the number already showing and proved nothing.
It has now been measured properly, on the changed row, with the result above.

## Regression

- `tests.html` 45/45, `tests-walls.html` 164/164, `tests-site.html` 47/47.
- Browser suite: see `regression.txt`. M02, TF04 and TF05 need map data from outside the computer, which these runs block. They failed the same way before this change.
- The new test EL19 fails on the old code and passes on the new.
- Sediment originals and the hotel file have the same checksums as before.

## Tradeoffs

- Strict, not forgiving: an entrance in a solid opening is reported, never moved or "repaired" into the nearest cut opening. That keeps the design freedom: the designer decides.
- Access is still worked out on the 6-inch grid. Through a cut opening, a door counts if it is at least one grid cell wide, as before. The clear width is a warning, not a block.
- Shut entrances add one mark each. The hotel with piers now shows 10 marks on Level 1, up from 8.

## Limits

- Straight walls only were changed by count. Curved walls, rows between columns and two browser tabs were not tried.
- Doors in openings are still missing from the IFC.
- "No way in" is per room. It does not say whether a building has a way in from the street (the hotel lobby still reaches the street through its ordinary doors).

## Next issue

The elevation still draws an opening that is not cut as a hole with a red outline, while plan, 3D and IFC show solid wall (BAY-01 fault 2). The preview count also measures walls, not openings lost (fault 3).
