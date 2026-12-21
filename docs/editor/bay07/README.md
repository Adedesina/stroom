# BAY-07: no edit takes an entrance away, or gives it another opening, without asking

2026-12-20, on `feat/opening-editor`, after BAY-06 (`d5710b4`). Every file used is a copy. Every step below was done with the real mouse and keyboard (`tests/bench/bay07.py`), on the code before and after.

![Where each entrance is](where.png)
![Asked, Sediment](asked-sediment.png)
![Asked, the number in a row](asked-count.png)

## What went wrong

- **The edit was written first and looked at afterwards.** In BAY-06, `commit()` put the column in the plan, in its history and in the browser's storage. Only then did it compare, and a message said the entrance had gone.
- **EL24 passed because it asked for exactly that**: the column stands, the entrance is gone, a message says so, undo brings it back. The test was wrong about what should happen, not about what did.
- **Two silent reassignments came out of the reproduction.** Neither changes the number of doors, so counting doors could not show them:
  - *One opening goes and another comes in one edit.* The engine then hands the ids out in order, and the entrance's id lands on another opening (15 ft away in the made case).
  - *Another number, evenly spaced.* Openings kept their number, not their place. On Sediment, 10 → 8 moved the entrances 184 and 224 in: number 4 ended up beside where 5 had stood.

## The fix

- **One check, in the one place every edit goes through** (`commit()` in `src/app.js`, `upset()` in `src/rows.js`). The edit is tried on a copy of the plan first. It is asked about if
  - an entrance would be gone, or would lose its door, and the edit itself does not say to take it away, or
  - an entrance would leave its space between the columns, or another opening of its row would stand as near (within an inch) or nearer to where it stood.
- **Until the answer nothing is kept.** The edit is only shown. "Leave it as it was", Esc, undo, another level or another edit drops it. "Do it anyway" keeps it as one ordinary step.
- **Never asked:** deleting an entrance, its row or its wall; taking a door out; "Like the others"; letting a row go; splitting a wall; moving a wall with its columns; stretching a wall whose row keeps its number.
- **Another number, evenly spaced:** each entrance now goes to the nearest opening, as it already did between columns. Where counting from the first already does that, the ids stay as they always were, so 10 → 8 → 10 is the row it was, id for id. Only where it does not is the numbering worked out, and stored in that edit. Where two are as near, it is asked. Where BAY-06 refused, it still refuses.
- **Plans made before are not touched.** The replay of edits already made is unchanged.

## Raw results

Middles in inches along the wall. Ids end in the number shown.

| Case | Doors before | Old code | New code |
|---|---|---|---|
| Disappearing host: a 36 in column on the entrance, no room beside it | 1 at 258 | **none**, no question | asked. Left: 1 at 258. Done anyway: none |
| Sediment with piers, "one between", then a column on entrance 4 | 4 at 729, 5 at 891 | **5 only**, no question | asked. Left: both, same places. Done anyway: 5 only |
| Uneven row: a column on entrance 4, room on both sides | 4 at 645 | 4 at 574.5, no question | asked (5′-10½″). Left: 4 at 645 |
| **Control**, uneven row: a column whose face touches the opening's edge | 4 at 645 | 4 at 604.5 | the same, not asked |
| **Control**, uneven row: a column in another space | 4 at 645 | 4 at 645 | the same, not asked |
| Sediment with piers, 10 → 8 evenly | 4 at 728.4, 5 at 891.6 | 4 at 912, 5 at 1116 | 4 at 708, 5 at 912, not asked |
| Sediment without piers, 10 → 9 evenly | 4 at 728.4, 5 at 891.6 | 4 at 810, 5 at 991.3, no question | asked (8′-3¾″). Left: both, same places |

Door width, height and swing are the same before and after in every case where the door stays.

**Writes to the browser's storage** (localStorage and IndexedDB, counted in the page):

| | While asked | Left with Esc | Left with the button | Done anyway |
|---|---|---|---|---|
| All 4 cases that ask | 0 | 0 | 0 | 2, one step |

In all of them the plan, the whole project document with its history, and the stored copy are the same byte for byte while asked and after leaving. (An ordinary edit to a plan this size also writes 2: the quick storage and its time stamp.)

**After it:** turning the next entrance changes only that door and is not asked about. Undo gives the plan before, redo the plan after, and the saved file opens as the plan after, in all 7 cases.

## IFC, read back with IfcOpenShell (`data/ifc-old.txt`, `data/ifc-new.txt`)

The files of old and new code have the same counts in every case. Every opening in the file is within 0.001 in of the app. What differs is only which id is on which opening after 10 → 8 (0–7 before, now 0, 1, 3–6, 8, 9).

| | Row openings in the file, before → after | "Door in an arch" listed as left out |
|---|---|---|
| Column on the entrance, done anyway | 5 → 4 | 1 → 0 |
| The same on Sediment, both levels | 9 → 8 | 2 → 1 (Level 1) |
| Touching column | 5 → 5 | 1 → 1 |
| Sediment with piers, 10 → 8 | 10 → **0 of 8** | 2 → 0 |
| Sediment without piers, 10 → 9, L1 / L2 | 10 / 10 → 7 / 8 of 9 | 2 → 2 |

**Known omissions, unchanged:**
- The door inside an arch or window is not written, only its glass. Stroom says so in the export window.
- An opening the wall is not cut for is not written, and is listed as "does not fit on its wall". After 10 → 8 with piers that is all 8 arches (BAY-04). **Both doors are still in the plan there, but they do not open**, as their arches are not cut.

## EL24, and the tests

- **EL24 was changed, and made stricter.** Before: the column stands, the entrance goes, a message says so. Now: the edit is asked about; left by the button, by Esc and by undo, the project and the stored copy are the same byte for byte; only "Do it anyway" lets the entrance go, and undo brings it back. Its check of a plan made before BAY-06 is untouched.
- **EL25 (new):** a touching column is not asked about; ids that would shift are; deleting is not; nothing that belongs to the edit runs before the answer.
- **EL26 (new):** another number leaves the entrance nearest to its place; there and back is the same row; a tie is asked about, and leaving it changes nothing.
- No other test and no tolerance was changed. EL23 (BAY-06's refusals) first failed on this change. The code was put right, not the test.
- BAY-02's check "the number put back is the plan before" failed on the first version of this change. That was a real fault (two new ids after 10 → 8 → 10), and it is fixed.

## Regressions

- **Browser tests: 152 of 155 in the full run.** TF04 and TF05 (large lots) need the network, which was blocked; they fail the same way without this change. M03 (another map test) timed out in that run and passed both times when run again by itself.
- **Unit pages:** 45, 164 and 47, no failures.
- **Plans from before:** all 143 saved plans from BAY-01 to BAY-07 and the hotel replay to the same state, old code against new.
- **BAY-02 to BAY-05 again, 17 cases.** Timings and random ids aside, only Sediment 10 → 8 in BAY-02 and BAY-04 differs, and only in which id is on which opening. Places, widths and cuts are the same. Without piers both entrances now work after it; before, one was shut.
- Two of the 17 (BAY-02 without piers, BAY-05 with piers) first stopped on a click timeout. They were run again and are the results given here.

## Supported

- Any edit that goes through the plan: drawing, moving, typing, deleting, pasting, suggestions, the elevation.
- Rows between columns and evenly spaced rows, one or more entrances. A single entrance or an ordinary door whose wall would vanish because of another edit.
- The checks were done on straight walls.

## Tradeoffs

- **One more click** where an edit costs an entrance. It can still be done.
- **10 → 8 now keeps other ids than before** (0, 1, 3–6, 8, 9 and not 0–7), so that the entrances stay near their places.
- Each edit is tried once on a copy first. That is the same work as a preview.

## Limits

- **A column that touches the opening, or takes part of its space, still moves the entrance within what is left** (40.5 in in the control). It is the same opening in the same space, so it is not asked about.
- **An entrance whose arch is not cut** (a column in front of it in an evenly spaced row) stays in the plan, is marked in red and does not open. It is not lost, so it is not asked about.
- When the number is changed in the elevation, the question comes up but the drawing under it shows the row as it still is.
- "Do it anyway" gives the entrance to the opening the engine picks. You can't pick another in the question.
- A plan that already lost a door gets it back only by undo.

## Next issue

After 10 → 8 on Sediment with piers, both street doors are in the plan but shut, because no arch is cut. The number is offered with a warning about the walls behind, but it does not say that the entrances will stop working.

## Raw data (`data/`)

`*.old.b7.json` and `*.new.b7.json` (each step), `rules.txt` (33 made edits through the check alone), `ifc-old.txt`, `ifc-new.txt`, `replay.txt`, `prior.txt`, `regression.txt`. Script: `tests/bench/bay07.py`.
