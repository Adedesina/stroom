# IFC4 export test: one hotel room (2026-12-19)

A test, not a feature: nothing in the editor calls it. It takes a **copy** of Level 3, Bedroom 1 of the Sediment hotel, writes it as
IFC4, and has other programs read it back. The hotel files are only read; their checksums are compared before and after each run.

| Step | Program | What it does |
|---|---|---|
| `run.py` | Stroom in Chrome | makes the copy, saves it with the editor's Export button, writes the IFC, edits the plan, writes it again |
| `verify.py` | IfcOpenShell, no Stroom code | works out from the project file what every element should be and measures the IFC against it, 1 mm pass mark |
| `blender.py` | Blender + Bonsai | opens it, measures it, saves it back, takes pictures |

Results: `docs/ifc/`. The room files and exports stay in `tests/ifc/out/`, outside git, like the hotel files.

## In the copy, not in the hotel
- A window (`nTESTwin`) in the wall to the next room. The room has no window of its own to test.
- Three long walls cut at the room's edge, and the end of a fourth trimmed 1.9 in so that the corner closes.
- Two empty storeys below, so that Level 3 keeps its height of 8001 mm.

## Setup (all local)
- `web-ifc` 0.0.81 (MPL-2.0): from the npm package, put `web-ifc-api.js`, `web-ifc.wasm` and `LICENSE.md` in `tests/ifc/vendor/`.
  sha256 `1de7dbdc6d21…` (js), `401f95450d58…` (wasm).
- `python3 -m venv ~/.venvs/stroom-ifc`, then `pip install ifcopenshell shapely numpy pytest`. IfcOpenShell 0.9.0.post1 is LGPL-3.0-or-later;
  its rule checker needs pytest (MIT).
- Bonsai (GPL-3.0-or-later) from extensions.blender.org, installed with `BLENDER_USER_RESOURCES=~/.venvs/stroom-ifc/blender`, so your own
  Blender settings are not touched.

## What it carries, and what it does not
- Carried: level, slab, straight and curved walls with their line and layer, curtain walls as glass, mullions, transoms and corner posts,
  a door and a window each cut into its wall, sizes as quantities, and Stroom's ids.
- Refused with a message, not exported wrongly: guards, plain glass walls, doors in curtain or curved walls, flat panes on a curve,
  slabs with holes.
- Left out: furniture, stairs, lifts, rooms, dimension lines, materials (Stroom has none: the layer says "Unspecified").
- The door leaf (44.45 mm) and the window pane are placeholders. Stroom has no frames or leaf thickness.
- Free curves go out as many short lines (under 0.3 mm off). Only circular arcs are true arcs.
- web-ifc 0.0.81 could not write IfcArcIndex, so arcs are trimmed circles, an older and more widely read form.
- Corners are not held to 1 mm of their own: which wall owns a corner is Stroom's choice. The check is that the corner has no gap and that nothing
  reaches past it.
- Change the number of panes in a glass wall and ids of the panes past the old count are new. The wall keeps its own.

## Not tested
Revit and Archicad (neither is on this Mac). Schema-valid and correct in Blender does not show that walls stay editable there.
