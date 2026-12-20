# BAY-04: the elevation shows a hole only where the wall is cut

2026-12-20, on `feat/opening-editor`, after BAY-03. All files are copies. Every step was done with the real mouse and keyboard (`tests/bench/bay04.py`), on the code before (`old/`) and after (`new/`) the fix.

![Before and after](before-after.png)
![Plan and 3D](plan-3d.png)

## The fault, reproduced

The elevation punched a hole for every opening it listed (`elevation.js`, `paint`), cut or not. On the hotel with piers, after 10 to 8 the elevation showed 8 glazed arches with red outlines.
Plan, 3D and IFC have none of them: the wall is solid on both levels. The same happened in a try (while pointing), not only after keeping.

## The fix (`src/elevation.js`, drawing only)

- **Each opening's hole is clipped storey by storey.**
  - On this level it is a hole only if `openingGeom(...).valid`, the same test the plan, 3D and IFC use.
  - In a wall above (a tall opening), it is a hole unless a wall meeting that one has its centre line inside the opening, the rule the cut up there uses.
  - The same happens in a try, since the drawing reads the tried state.
- **An opening that is not cut** stays drawn over the solid wall: a light red hatch, a red dashed outline, the words "not cut", and no glass tint. It is still selected by a click on it. Its handles, fields, row and id are unchanged.
- **Red outline only where it is not cut, or something else is wrong** (overlap with another opening, slab or gap). A wall that only touches an opening no longer turns it red.
- The canvas records what it drew (`data-cut`, per opening, per storey), so tests can compare it with the cut.
- No geometry, id, op, save, history or IFC code changed.

## Counts (Level 1 row on the elevation; Level 2 read on Level 2 itself)

"Cut" is what plan, 3D and IFC are made from (the analysis). "Holes" is counted from the elevation's own pixels. "Drawn" is the elevation's record.

| Case | Stage | Openings | Cut L1 | Holes, old | Holes, new | Drawn L1 / L2, new | Cut L2 |
|---|---|---|---|---|---|---|---|
| Hotel with piers 10 to 8 | before | 10 | 10 | 8* | 8* | 10 / 10 | 10 |
| | pointing at 8 | 8 | 0 | **6** | 0 | 0 / – | |
| | kept | 8 | 0 | **6** | 0 | 0 / 0 | 0 |
| | later edit: width 9 ft | 8 | 4 | 8 | 4 | 4 / – | |
| | undo, redo, reopened | as before / kept / kept | | | match | match | 0 |
| Hotel without piers 10 to 8 | kept | 8 | 6 | **7** | 6 | 6 / 8 | 8 |
| 4 halls, rectangles 4 to 5 | pointing and kept | 5 | 4 | **5** | 4 | 4 | – |
| | later edit: width 6 ft | 5 | 4 | 5 | 4 | 4 | – |
| Clear span 4 to 5 (control) | every stage | 5 | 5 | 5 | 5 | 5 | – |

\* At this zoom the wall between two arches is narrower than the 6 px the pixel counter needs, so two pairs count as one. The elevation's own record and the pictures show 10.

At every stage of all four cases, the elevation's record equals the cut: before, pointing, Esc with the pointer still, kept, the later edit, undoing it, undo, redo and reopened. Full stage-by-stage counts are in `regression.txt`; raw data is in `old/` and `new/`.

**IFC, exported from the reopened file (Level 1):** the same before and after the fix.

| | IfcWindow | IfcOpeningElement |
|---|---|---|
| Hotel with piers | 10 | 26 |
| Hotel without piers | 16 | 32 |
| 4 halls | 4 | 4 |
| Clear span | 5 | 5 |

The hotel counts include Poplar Street's 10. They match the cut counts. Geometry, ids and the saved file are untouched: the fix only draws.

## Supported inputs

Straight walls (tested; curved walls share the code but were not run); arches and rectangles; glazed and open openings; doors in openings; rows and single openings; tall openings through 2 levels; ordinary doors in the wall.
Openings in the walls above, drawn for reference, follow the same rule.

## Tradeoff

Where the wall above has a wall meeting it, the elevation applies the cut rule itself instead of reading the upper level's analysis. That level's analysis is not worked out while you edit this one. The hotel without piers is a check that the two agree: 8 of 8 drawn and 8 of 8 cut on Level 2.

## Limits

- Chrome, headless, 1440×900. Curved walls were not run in this benchmark (the code path is the same).
- The small pictures in the arrangement strip still draw every opening alike. They show the warning mark, not which ones would be cut.
- The pixel counter merges holes closer than 6 px. The record in the canvas is exact.
- 3D was checked by the shared analysis and the IFC, not by its pixels: in the default 3D view the street front faces away.

## Next issue

The strip's sentence still counts walls touched ("Runs into 18 walls or columns behind") with the thickness rule. It does not say how many openings would not be cut (8). And the "Goes up into Level 2, and cuts the walls there too" note still shows when nothing is cut.
