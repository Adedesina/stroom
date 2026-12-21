# Repeating an opening: placement or geometry engine?

**Answer: placement.** Stroom's cutting was already good enough. It cut every arch that was put in a clear place, on both levels, in 3D and in IFC (BAY-05). What was missing: Stroom never looked for clear places. It offered one even row, and on Sediment every arch of that row lands on a pier. One small measuring fault was part of it: "between columns" only looked at Level 1.

So there is no new geometry engine. There are two new pieces of arithmetic, and the five steps on top of them.

## Sediment, 10 arches to 8

| | Before | Now |
|---|---|---|
| Even row, 17 ft apart | 0 of 8 cut | Still offered. The card says 0 of 8 clear |
| Clear arrangements offered | none | 2, both 8 of 8 on Level 1 and Level 2 |
| Entrances | could move or be refused | Same openings, doors and swing. They did not move |

An even row of 8 is impossible with these piers and this width (proved in BAY-05). The two clear ones leave spaces 3 and 8 as solid wall. **Whether that is good architecture is your call; Stroom only shows it.** Without the piers, 8 arches fit evenly, 14 ft 5 in apart.

![Chosen, before confirming](sediment-chosen.png)
![The even row, with what is in the way](sediment-even-hits-piers.png)

## The five steps

1. Pick an opening, open its elevation, press **Choose places…**
2. Drag the two blue handles, or type From and To.
3. Change the number: − and +, the wheel, or type it. The line beside it says how many fit clear.
4. Each arrangement shows on the wall, in plan and in 3D. Red is what stands in an opening, with its size.
5. Click one, then **Use this** or Enter. Cancel or Esc leaves everything as it was.

The arrangements: evenly spaced and all clear (if there is one), as near to even as fits, centred in the spaces, narrower (only when too many are asked for), and the plain even row with its conflicts. A plain even row that hits something can still be used.

Chosen places are kept as places. If the wall or a column changes later, they stay where they are, and an opening that something then stands in is marked, not moved.

## How it works

- `src/clear.js`: what stands along the wall, by its real faces, on every level the opening reaches: columns, walls, other openings, and stretches with no wall above.
- `src/fit.js`: from those clear spaces, how many fit, the clear even row nearest to the usual one, and the clear places nearest to even. Exact, not trial and error.
- Neither knows about arches, piers or Sediment.

## Benchmark

Real mouse and keyboard in the real app, on copies.

| Case | Asked | Cut and clear | Level |
|---|---|---|---|
| Sediment with piers | 10 to 8 | 8 of 8 | 1 and 2 |
| Sediment without piers | 10 to 8 | 8 of 8, even | 1 and 2 |
| Sediment, one more than fits | 10 to 9 | 9 of 9, each 10 ft 3 in, not 10 ft 4 in | 1 and 2 |
| Sediment, only 30 to 100 ft | 4 | 4 of 4 | 1 and 2 |
| Four halls | 4 to 5 | 5 of 5, even | 1 |
| Clear wall | 4 to 5 | 5 of 5, even | 1 |
| A space exactly as wide as the opening | 4 to 3 | 3 of 3 | 1 |
| Uneven columns, with an entrance | 6 to 4 | 4 of 4 | 1 |
| The same wall at an angle | 6 to 4 | 4 of 4, same places | 1 |
| Entrance in a narrow space | 4 to 6 | 6 of 6 | 1 |

In each case: nothing written while choosing or after Cancel, one step added, undo, redo and reopening exact, and the next edit works. A change of number took 3 to 21 ms.

Checked without Stroom's own measuring:
- **Clear spaces** worked out from raw wall coordinates (`tests/bench/bay05_clear.py`): no overlap in any case, and what each card says is true, also for the ones not chosen.
- **IFC**, read with IfcOpenShell: every hole is there, within 0.001 in of the app, and no other wall runs into one. With the holes shifted 20 in on purpose, the check reports it.
- **The solver** against trying every position on a fine grid, on 1,900 made-up walls: nothing missed.

## Faults found and fixed on the way

- The conflict count was wrong at first and called every arrangement clear. Now each card is measured in the benchmark.
- A column drawn along the wall on the level above was taken for the wall itself.
- After Cancel, the card under a resting pointer started a new preview.

## Tests

- EL30, EL31, EL32 are new, and 4 checks on the unit page.
- **Browser tests:** 159 of 161. TF04 and TF05 need the network, which was blocked.
- **Unit pages:** 49, 164 and 47, no failures.
- **Earlier benchmarks** (BAY-02 to BAY-05, 17 cases; BAY-07 and BAY-08, 12 cases): the same as before this change, but for timings and one random id. BAY-02 without piers stopped on a click timeout beside other checks, as it did before this change, and passed when run by itself.
- **Plans from before:** all 174 replay to the same state.

## Limits

- One width, in one wall. A row does not yet run around a corner. One curved wall was tried once (5 of 5 cut); there is no lasting test for it.
- "Clear" means touching is allowed. There is no minimum distance to a pier yet.
- The plain row has to keep an entrance's number, so with fewer openings than that number it is refused, and the card says why. The clear arrangements are not affected.
- An older copy of Stroom that opens such a plan would space the row evenly again.

## What other tools do

- **AutoCAD Architecture** puts windows evenly between grid lines: it shows the most that fit, and you type fewer. This is the nearest to what you described. [Help](https://help.autodesk.com/cloudhelp/2015/ENU/AutoCAD-Architecture/files/GUID-8127CA0E-A7D3-49C2-82D0-9B5669491D99.htm)
- **Revit** arrays by spacing or by total length, and the number can be changed later. [Help](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-683B5686-405B-4B0F-BEBB-465EA61C61D3.htm) Curtain grids go by fixed distance, number or maximum spacing. [Help](https://help.autodesk.com/cloudhelp/2020/ENU/Revit-Model/files/GUID-B9263125-74EA-4C78-AAAA-F40916EFE2DB.htm) When an opening cannot be cut, it offers to cancel or delete. [Help](https://help.autodesk.com/cloudhelp/2022/ENU/RevitLT-Troubleshoot/files/GUID-3C9C035F-BFA8-44A5-923A-C4E75F5D5E1C.htm)
- **Archicad** distributes between two end elements. [Help](https://help.graphisoft.com/AC/27/INT/_AC27_Help/030_Interaction/030_Interaction-78.htm)

In the help pages read, none of them picks the clear spaces for you or says beforehand which openings would hit something. That is not proof that none can: these are help pages, and the tools were not run.
