# Follow-up to BAY-08: ordinary openings are not taken away without asking

2026-12-20, after BAY-08 (`558e1f5`). The owner's choice. Copies only; real mouse and keyboard (`tests/bench/bay08.py`).

![Wall at an angle](asked-offset.png)
![Sediment](asked-sediment.png)

## The rule

In a row between columns, an edit to something else that leaves the row with fewer openings is asked about first (`without()` in `src/rows.js`). The question says how many, and a red cross in the plan marks each. An opening you changed by itself is asked about even if another comes in elsewhere.

**Not asked about:** deleting an opening, its row or its wall; picking an arrangement; a column that leaves the row with as many openings; an evenly spaced row whose own rule is to change the number.

## Raw results

| Case | Openings before | Old code | New code, done anyway |
|---|---|---|---|
| Wall at an angle, partition in a space with two | 8 | 6, no question | asked: 6. `r89k3fn-6` (756.875 in) and `-7` (849.625 in) go |
| Uneven row, 36 in column on the first opening | 5 | 4, no question | asked: 4. `rluwpb2-0` (65 in) goes |
| Sediment with piers, 36 in column on the first arch | 9 | 8, no question | asked: 8. `rzn5rx0-0` (72 in) goes |

- While asked, and left with Esc or the button: 0 writes; plan, history and stored copy the same byte for byte.
- Entrances did not move in any of them. Next edit, undo, redo and reopening are right in all three. IFC counts and places are the same for old and new code.

## Tests

- **EL29 (new)** covers the above.
- **EL27's last control was changed.** It said a column in another space is not asked about. That column takes an ordinary opening away, which the test had not looked at. It now must be asked about, without naming an entrance, and the entrance must not move.

- **EL14 and EL16 now answer the question.** Each has a column edit that takes an ordinary arch away. They must be asked and nothing may have changed, and only then "Do it anyway". What they checked before is unchanged.

## Regressions

- **Browser tests:** 154 of 158 in the full run. TF04 and TF05 need the network, which was blocked. EL14 and EL16 failed there because they did not answer the new question; changed as above, both pass. The app's code is the same in both runs.
- **Unit pages:** 45, 164 and 47, no failures.
- **BAY-02 to BAY-05, 17 cases:** the same as after BAY-08, but for timings and a random id.
- **BAY-07, 7 cases:** the same answers and places.
- Two of these (BAY-02 no piers, BAY-07 Sediment 10 to 8) stopped on a click timeout in the full run, while other checks ran beside them. They passed when run again.
- **Plans from before:** all 174 replay to the same state.

## Tradeoffs and limits

- **Deleting a column is asked about too** when two spaces become one and an opening goes.
- There is no "keep it" button: there is no space left for the opening.
- If a column move takes one ordinary opening and brings another in elsewhere, the number is the same and nothing is asked.
- Curved walls were not tried.
