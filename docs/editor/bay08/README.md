# BAY-08: an edit to something else no longer moves an entrance without saying how far

2026-12-20, on `feat/opening-editor`, after BAY-07 (`f196b8c`). Every file used is a copy. Every step was done with the real mouse and keyboard (`tests/bench/bay08.py`), on the code before and after.

![Where each entrance stands](where.png)
![Asked, uneven row](asked-uneven.png)
![Asked, wall at an angle](asked-offset.png)
![Sediment, pointing at 8](sediment-pointing.png)
![Sediment, 8 kept, and the offer](sediment-offered.png)

## What went wrong

A row between columns centres its opening in the clear space. The new column's face only touches the opening's edge, but it cuts that space short: 522 to 768 in becomes 522 to 687 in. The middle goes from 645 to 604.5 in. BAY-07 asked only when an entrance was lost or came into *another* opening. Here it stays in the same one, so it was let through, and test EL25 said that was right.

## The fix

- **Same check, same question** (`commit()` and `ask()` in `src/app.js`, `upset()` in `src/rows.js`). The edit is tried on a copy, and the distance each entrance goes along its wall is measured from where it stands in the room (`slides()`). From 1/16 in it is asked about. The question gives the distance, and an arrow in the plan shows from where to where.
- **Staying put is compared every time** (`keepPlaces()`). The same edit is tried with the entrance held. If its opening is still cut, and is no deeper in a column, another opening or the wall's end than before, a third button offers "Do it, but keep the entrance where it stands". If not, the question says there is no room for it to stay. Both are one step.
- **Holding uses what a row already has** for one opening moved by hand (`own.ds`). Nothing new is stored in the file.
- **Direct edits are not asked about:** moving the entrance, changing its opening or its row, picking a number, deleting, moving a wall with its columns.
- **Picking a number (Sediment 10 → 8) is a direct edit**, so there is no question. Pointing at the number now shows how far each entrance would go. After the click, "Put them back where they stood" is offered where that fits. It is never done by itself.

## Raw results

Middles in inches along the wall.

| Case | Entrance | Before | Old code | New: moved | New: kept | Openings cut, moved / kept |
|---|---|---|---|---|---|---|
| Uneven row, column touching | `rluwpb2-4` | 645 | 604.5, no question | asked (3′-4½″): 604.5 | **645** | 5 of 5 / 5 of 5 |
| Wall at an angle, two in each space, partition touching | `r89k3fn-5` | 640.75 | 612.437, no question | asked (2′-4⅜″): 612.437 | **640.75** | 8 of 8 / 8 of 8 |
| Sediment with piers, 10 → 8 | `rzn5rx0-4`, `-5` | 728.4, 891.6 | 708, 912 | shown (1′-8⅜″ each): 708, 912 | **728.4, 891.6** | **0 of 8 / 2 of 8** |
| Sediment without piers, 10 → 8, Level 1 | `rzn5rx0-4`, `-5` | 728.4, 891.6 | 708, 912 | shown: 708, 912 | **728.4, 891.6** | 6 of 8 / 6 of 8 |
| **Near miss**: the same partition, 1 in short of the wall | `r89k3fn-5` | 640.75 | 640.75 | 640.75, not asked | | 8 of 8 |
| **Control**: column in another space, uneven row | `rluwpb2-4` | 645 | 645 | 645, not asked | | 5 of 5 |
| **Control**: partition in another space, wall at an angle | `r89k3fn-5` | 640.75 | 640.75 | 640.75, not asked | | 6 of 6 (see Next issue) |

The wall at an angle is test data, not a real building: 10 in thick, drawn at 143°, met by thin partitions at uneven distances on one side.

**On Sediment, keeping matters:** moved, both street doors are shut, as no arch is cut. Kept, both their arches are cut and the doors open. The other six are still not cut.

| | While asked or pointing | Left with Esc | Left with the button | Done |
|---|---|---|---|---|
| Columns | 0 writes | 0 | 0 | 2, one step, moved or kept |
| Number picked | 0 writes | 0 | no question, so no button | 6, one step (the old code writes 6 too); 8, two steps when put back |

While asked and after leaving, the plan, the document with its history and the stored copy are the same byte for byte. In every case the next edit changes only that door, undo gives the plan before, redo the plan after, and the saved file opens as the plan after. No errors. The write counts for a picked number include the script looking at the other level.

## IFC, read back with IfcOpenShell (`data/ifc-old.txt`, `data/ifc-new.txt`)

| | Entrance opening went, in the file | Row openings in the file |
|---|---|---|
| Uneven row: moved / kept | 40.5 in / 0 | 5 / 5 of 5 |
| Wall at an angle: moved / kept | 28.313 in / 0 | 8 / 8 of 8 |
| Sediment with piers: moved / kept, both levels | not in the file / 0 | 0 / 2 of 8 |

- For the same choice, old and new code give the same counts and places. The file agrees with the app to 0.001 in.
- Unchanged: the door inside an arch or window is not written, only its glass, and openings that are not cut are left out. The export window lists both.

## Tests

- **EL25 was changed, and made stricter.** It said a touching column must *not* be asked about, and checked only that the door still existed, not where. It now must be asked about, with nothing written before the answer. The rest of it is as it was.
- **EL27 (new):** the distance; staying put, with undo and redo; half an inch deeper there is no room to stay; just off the wall, and in another space, nothing is asked.
- **EL28 (new):** the distance shown before the click is the distance it goes; no question; put back; undo; and the offer does not make the drawing smaller.
- **A fault of this change, found by BAY-04's pixel check:** the offer first had a line of its own, and the elevation shrank to half its size. It now stands on the line that is already there. EL28 checks it.
- No tolerance was changed.

## Regressions

All on the final code.

- **Browser tests: 155 of 157.** TF04 and TF05 (large lots) need the network, which was blocked.
- **Unit pages:** 45, 164 and 47, no failures.
- **BAY-02 to BAY-05 again, 17 cases:** the same as after BAY-07, value for value. Only timings and one random id differ.
- **BAY-07's 7 cases again:** the entrances end in the same places. Only the touching column differs: it is now asked about.
- **Plans from before:** all 171 saved plans replay to the same state, old code against new. 28 of them were made for this task or by the BAY-07 script.

## Supported

- Any edit that goes through the plan and moves an entrance in a row: columns and walls drawn, moved, typed or deleted, and a wall made longer or shorter.
- Rows between columns (one or more in each space) and evenly spaced rows; walls at any angle; one or more entrances.

## Tradeoffs

- **Making a wall longer is now asked about too**, if its row then moves an entrance. BAY-07 let that through. It is asked once, when the drag ends.
- **A kept entrance is held off its regular place.** The space either side of it is no longer even, and it keeps that offset when the row changes again.
- Only entrances are held. An ordinary opening beside one still goes to its new place.

## Limits

- Ordinary windows and arches that move are not asked about.
- An entrance that is lost or changes opening is asked about as in BAY-07, without the third button.
- A single opening that is not in a row does not move by itself, so there is nothing to ask.
- Checked on straight walls. Curved walls use the same measure but were not tried.
- The arrow is drawn in the plan only, not in 3D.
- After "Put them back" the row is two steps in the history, not one.

## Next issue

**A column can still remove ordinary openings without a question.** In the control on the wall at an angle, a partition in another space leaves too little room for two openings there. `r89k3fn-6` and `-7` go, and the wall has 6 openings, not 8. No entrance is touched, so nothing is asked. Old and new code do the same; undo brings them back.

## Raw data (`data/`)

`*.old.b8.json` and `*.new.b8.json` (each step), `rules.txt` (33 made edits through the check alone), `ifc-old.txt`, `ifc-new.txt`, `replay.txt`, `prior.txt`, `regression.txt`, `bay07-again.txt`. Scripts: `tests/bench/bay08.py`, `tests/bench/bay08_ifc.py`.
