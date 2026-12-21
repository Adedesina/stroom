# BAY-06: "one between each two columns" keeps the entrances and the ids

2026-12-20, on `feat/opening-editor`, after BAY-05. Every file used is a copy. Every step was done with the real mouse and keyboard (`tests/bench/bay06.py`), on the code before the fix (`62ceb5b`) and after it.

![Which opening is which](ids.png)
![Sediment in Stroom](sediment.png)
![Refused, and said](refused.png)

## What went wrong

A row holds its openings by number, and what one opening has of its own (its door, its own size) by the same number. When a row went from even spacing to "between columns", nothing recorded which opening stood where. So the engine took every opening for a new one, gave it a new number, and deleted what belonged to the old numbers. The doors were in there.

Two more things came out of the reproduction:
- **Ids were not only new, some were reused for another opening.** On Sediment, `rzn5rx0-6` was the 7th arch before and the 1st after, 82 ft away.
- **One opening made into a row lost its door too.** It was deleted and new ones were drawn.

## The fix

- **Which opening becomes which is worked out once, when the arrangement is picked, and stored in that edit** (`src/rows.js`, `carry`). The engine's own replay is unchanged for edits without it, so plans made before open exactly as they did.
- **An entrance** goes to the nearest new opening, in its own space between columns. In a space shared with a plain opening, the entrance is the one that stays.
- **The other openings** keep their order, as many as can stay, moving least. New ones get numbers never used before in that row.
- **A single opening** made into a row keeps its id and its door. A row that goes back to even spacing keeps its ids too.
- **No clear answer, no change.** The arrangement is pale, its tooltip and a click say why, and nothing is written:
  - *an entrance would be left with no opening* (its space is too narrow, two entrances want one place, or the new row has fewer openings than its number)
  - *it is not clear which opening an entrance should go to* (two within an inch of equally near)
- **The same stop** covers any other change to the row in the elevation that would drop an entrance, such as a wider width.
- **A column or wall edit is never blocked.** If it takes an entrance's space, the column stands and Stroom says "An entrance went: no room is left where it stood. Undo brings it back".

No opening is placed anywhere it was not placed before. Only the ids and doors differ.

## Before and after (ids end in the numbers shown)

| Case | Ids before | Doors | Old code: ids, doors | New code: ids, doors |
|---|---|---|---|---|
| Sediment, piers, "one between" | 0–9 | 2 (4, 5) | 6–14, **0** | 0, 1, 3–9, **2** (4, 5) |
| Sediment, piers, 10 → 8 evenly | 0–9 | 2 (4, 5) | 0–7, 2 | 0–7, 2 (same as before) |
| Sediment, no piers, "one between" | 0–9 | 2 (4, 5) | 6–8, **0** | refused: both entrances share the one middle space |
| Sediment, no piers, two in each space | 0–9 | 2 (4, 5) | 6–11, **0** | 0, 2, 4, 5, 7, 9, **2** (4, 5) |
| Test data: five uneven spaces, door in 4 | 0–5 | 1 (4) | 5–9, **0** | 0, 1, 2, 4, 5, **1** (4) |
| Test data: entrance's space too narrow | 0–3 | 1 (1) | 2–5, **0** | refused |
| Test data: one entrance, made into 3 | n8uegye | 1 | three new ids, **0** | n8uegye and two new, **1** |

Door values on Sediment, before and after: 96 in wide, 168 in high, opening out (swing 1), in 4 and in 5. On the uneven row: 40 in wide, 86 in high, opening in (swing −1). All identical.

The arches with entrances moved 0.6 in on Sediment and 77 in on the uneven row (to the middle of the space, which is what the card does). A door stands in the middle of its opening, as always.

## Checks on each case, new code

| | Tried, then Esc | Next edit (turn the first door) | Undo = before | Redo = after | Reopened = after |
|---|---|---|---|---|---|
| Sediment, piers, "one between" | nothing written | only that door | yes | yes | yes |
| Sediment, piers, 8 evenly | nothing written | only that door | yes | yes | yes |
| Sediment, no piers, two in each | nothing written | only that door | yes | yes | yes |
| Uneven row | nothing written | only that door | yes | yes | yes |
| One entrance made into 3 (and into 2) | nothing written | only that door | yes | yes | yes |
| Refused (3 cases) | nothing written | – | – | – | yes |

"Nothing written" and "refused" compare the whole project document, history included, byte for byte.

**Disappearing host.**
- *Its space goes in the same edit* (narrow row; Sediment without piers): refused, as above.
- *A column is drawn in its space afterwards:* the column stands, the entrance goes, Stroom says so. One undo gives everything back exactly.
- *Its wall is deleted:* wall, row, openings and door go together, as asked. One undo gives everything back exactly.

## IFC, read back with IfcOpenShell (`data/ifc.json`)

Sediment with piers, both levels:

| | Before | After, old code | After, new code |
|---|---|---|---|
| Row openings, L1 / L2 | 10 / 10 | 9 / 9 | 9 / 9 |
| Windows in all, L1 / L2 | 20 / 20 | 19 / 19 | 19 / 19 |
| Ordinary doors, L1 / L2 | 12 / 10 | 12 / 10 | 12 / 10 |
| Ids of the row's openings | 0–9 | 6–14 | 0, 1, 3–9 |
| "Door in an arch" listed as left out | 2 | **0** | 2 |
| Largest difference from the app | 0.000 in | 0.000 in | 0.000 in |

**Known omission, not changed here:** the door inside an arch or window is not written to the IFC, only its glass. Stroom says so in the export window. So the lost doors never showed as a difference in the IFC's own contents, only in that line, which went from 2 to none.

An opening the wall is not cut for is left out as well, and listed as "does not fit on its wall": all 8 after 10 → 8 evenly with piers (BAY-04), and 2 of 4 in the narrow row.

## Regressions

- **Browser tests: 151 of 153.** The two that fail are the large-lot map tests TF04 and TF05, which need the network; it was blocked. They fail the same way without this change. The suite includes EL14, EL16, EL17 and EL19–21, unchanged, and three new ones. EL23 got a third check after that run (a wider width that would drop an entrance); EL22–24 were run again and pass.
- **Unit pages:** 45, 164 and 47, no failures.
- **Plans from before:** all 129 saved plans from BAY-01 to BAY-06 and the hotel replay to the same state at every step with a row, old code against new.
- **BAY-02 to BAY-05 again, 17 cases:** all the same but for what this change is meant to do. Timings, random ids and the added tooltip aside, the only difference is Sediment in BAY-05: the ids stay and the doors are there. Places, cuts and overlaps are the same at every stage, and the 8 arches take **5 steps instead of 11**, as no entrance has to be put back. For that, `bay05.py` now skips putting back an entrance that is still there.

## Supported

- Rows and single openings in straight or curved walls (the sums run along the wall; the checks here are on straight ones).
- Even spacing to between columns, between to even, one to two or three in each space, and one opening to a row.
- Any number of entrances. Arches and rectangles.

## Tradeoff

- **Some arrangements that used to go through are now refused**: those that dropped an entrance. The way on is to take the door out, move the entrance, or let the row go.
- After "between columns", an even number in which two entrances want the same place is refused, though the same number was offered while the row was even. There the numbers simply run on from the first.

## Limits

- **Even to even is as it was.** Going 10 → 8, the first eight stay by number, so the entrances keep their ids and doors but slide 184 and 224 in along the wall with their arches. Nothing is lost, but it is not the nearest arrangement.
- **A plan saved after the old card already lost its doors.** They come back only by undo.
- **Only doors stop an arrangement.** An opening with its own size but no door may still go with its space, as the card's count says.
- "One between" still looks at the current level's columns only (BAY-05).

## Next issue

Doors inside arches are not in the IFC. On Sediment that is both street entrances, and it is why losing them could not be seen in the export.

## Raw data (`data/`)

`*.old.b6.json` and `*.new.b6.json` (each step), `snug.*.host.json` (the column, then the wall deleted), `ifc.old.json`, `ifc.json`, `replay.txt`, `prior.txt`, `regression.txt`. Scripts: `tests/bench/bay06.py`, `bay06_ifc.py`, `bay06_replay.py`. New browser tests: EL22, EL23, EL24.
