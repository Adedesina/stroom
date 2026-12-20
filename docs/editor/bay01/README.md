# BAY-01: changing the number in a row when something stands in the way

Evidence only. No Stroom source file was changed. 2026-12-20, on commit `3e535da`. Real mouse and keyboard, in separate browser windows that
could reach this computer only. `change.py`, the script behind the earlier picture, wrote `setRow` directly and skipped the preview.

## Result

**No data is lost. The cuts are held back.** An opening is stored in the row, but its hole is left out when the centre line of another wall
meets its wall inside it (`openings.js`, `valid`). Undo, redo, a saved file opened in a new window, undo there, and the old number picked again
all gave back identical rows, openings, doors and cuts, in all four drawings.

| Drawing | Change | Stored in the row | Cut on Level 1 | Cut on Level 2 | New red marks, L1 / L2 |
|---|---|---|---|---|---|
| Hotel copy, 36 hand-drawn piers | 10 to 8 | 8 | **0** | **0** | 8 / 8 |
| Same hotel, no piers | 10 to 8 | 8 | 6 | 8 | 2 / 0 |
| Unrelated building, rooms behind (test data) | 4 to 5 | 5 | 4 | one level | 1 |
| Same front, clear span (test data) | 4 to 5 | 5 | 5 | one level | 0 |

Level 2 stores no openings of its own. Its cuts are worked out from Level 1.

![Hotel](hotel-10-to-8.png)
![Controls](controls.png)

## The raw row (hotel with piers, High Street)

- Row `rzn5rx0` on wall `w5adrgy`: `n` 10, then 8. `own` is the same before and after: numbers 4 and 5 (counted from 0) each hold a door 16 cells (8 ft) wide, 168 in high.
- Openings before: `rzn5rx0-0` to `-9`. After: `-0` to `-7`. `-8` and `-9` leave because eight were asked for.
- Not cut after, Level 1: `-0` to `-7`. Level 2: the eight matching `up:rzn5rx0-N:w3oiziq`.
- Without piers, not cut after: `-2` and `-5`, at the two lobby side walls.
- Poplar Street, row `rx1xfoz`: 10 stored and 10 cut, before and after. Ordinary doors: 12 on Level 1 and 10 on Level 2, same IDs throughout.
- An opening dropped by a smaller number keeps its own size in the row: 4 to 3 and back to 4 restored it, also after saving and reopening.

Full rows, IDs and cuts: `*.result.json`.

## IFC, read back with IfcOpenShell

24 files, no Stroom code. Lines were sent through every stored opening and compared with what the project file says stands across it:
**0 disagreements** (`ifc-read-back.txt`). An opening that is not cut is solid wall in the IFC. The export window lists it under "Left out": "does not fit on its wall".
The IFC alone therefore cannot tell a held-back arch from one that never existed. Only the Stroom file keeps it.

## Can the edit be cancelled?

| Way out | Anything saved? | Preview gone? |
|---|---|---|
| Move the pointer off the number | No | Yes |
| Press, then let go elsewhere | No | Yes |
| Close the elevation while pointing | No | Yes |
| Wheel, then Esc within 0.7 s | No | Yes |
| Esc while the pointer stays on the number | No | **No**: it comes straight back, even after three presses |
| Wheel, then do nothing | **Yes, saved by itself after 0.7 s**, conflicts included | Undo restores it |

## Previewing against committing then warning

| | Pointing at a number | After the click |
|---|---|---|
| Saved to the drawing | Nothing | One step, undone with one press |
| Red marks on the plan, count in the top bar | Shown: 8 | Shown: 8 |
| Red outlines in the elevation | Shown | Shown |
| Written sentence | Still about the **old** number ("7"). The new one ("18") is only in the hover text | About the new number |
| Says openings will not be cut | No | Only in the list of checks |
| Level 2 | Counted in the number, not shown as a separate result | Red marks once Level 2 is opened |

Previewing is the safer of the two, and Stroom already does it. It falls short in what it says, not in when it appears. The unattended wheel save bypasses it.

## Faults found (not fixed)

1. **False "way in".** An entrance in an opening that is not cut still counts as a working door, if no wall crosses the door itself. On the test
   building Hall 2 gets no "no way in" mark, though its wall is solid. On the hotel it is `rzn5rx0-4`.
2. **The elevation draws held-back openings as holes**, with a red outline. The plan, 3D and IFC show solid wall.
3. **Two measures of "in the way".** The preview counts walls that overlap an opening by any amount. The cut is refused only at a centre line. With piers, 10 arches
   warn of 7 although all 10 are cut. The sentence counts walls, not the openings that would go.
4. **Esc** does not clear the preview while the pointer rests on a number.
5. **The wheel saves by itself**, with conflicts.

## Corrections to earlier statements

- "All the arches disappeared" was true of what is built, not of the data.
- The piers were not the only cause: without them, 2 of 8 would still not be cut.
- `change.py` found "eight piers in the way" from pier positions it worked out itself. With piers drawn by hand the result is the same, 0 of 8 cut. The hand-drawn piers
  stand up to 3.6 in off the middle between two arches, not the 1.2 in stated before.

## Limits

- Straight walls, evenly spaced rows, one browser (Chrome), one window size. Not tried: curved walls, "between columns" rows, locked gaps, two browser tabs.
- The unrelated building's walls come from a prepared file; its windows were drawn and changed by hand input. Only the piers and the changes were by hand on the hotel.
- IFC was checked by lines at four places across each opening at one height per level, not by the whole outline. No other BIM program was used.
- The older editor tests were not run again, since no source file changed. Both Sediment originals and the hotel file have the same checksums as before.

## Run again

`tests/bench/bay01.py` (`fixtures`, `piers`, `run NAME FROM TO`), `bay01_ways.py`, `bay01_door.py`, then `tests/ifc/bay01.py FOLDER`.
