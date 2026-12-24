# Export IFC: how it is tested (2026-12-19, experimental)

The editor's **Export IFC** button (`src/ifc.js`, `src/ifcdialog.js`) writes one level, or the selected walls, as IFC4. These scripts use
it the way a person does and have other programs read the files the browser saved.

| Step | Program | What it does |
|---|---|---|
| `run.py` | Stroom in Chrome | clicks, drags and types; saves IFC and project files; edits, reopens, cancels |
| `verify.py` | IfcOpenShell, no Stroom code | works out from the project file what every element should be and measures the IFC against it, 1 mm pass mark |
| `blender.py` | Blender + Bonsai | opens two of the files, counts what arrived, takes pictures |

Pictures and the last report: `docs/ifc/`. The files themselves stay in `tests/ifc/out/`, outside git, like the hotel files.

## The drawings (test data)
- **Hotel room**: a copy of Level 3, Bedroom 1 of the Sediment hotel. Three long walls are cut at the room's edge and the end of a fourth is trimmed
  1.9 in so that the corner closes. Two empty storeys below keep its height. It has no window, and none was added.
- **Studio**: drawn from nothing by the script: plain and curtain walls, an arc, a free curve, a glass partition with a door, a terrace with guards,
  windows, a sofa, plan turned 135 degrees.
- **Every level of a copy of the hotel**: a limit test. Failures there are limits to write down. They do not decide pass or fail.

The hotel files are only read. Their checksums are compared before and after each run.

## What it does not do yet
- One level per file. Stairs, lifts, rooms, furniture, dimension lines and the site are left out. A wall's material is what was chosen for it (Made of), or "Unspecified" when nobody said.
- Door leaves (44.45 mm) and window panes are placeholders: no frames. A pair of doors is one panel.
- Free curves go out as short straight lines. Small drawings stay within 1 mm. Big hotel curves do not, and the window says by how much.
- A wall or column standing in a glass wall: the glass runs on through it, as Stroom draws it.
- Where a partition meets glass half way along, the glass wall gets a solid post of the partition's thickness. These posts are numbered in order, so
  the id of a post can move to another one when a partition is added. The same goes for panes past a changed pane count. Walls, doors, windows and
  the slab keep theirs.
- Wall ends follow Stroom's own joins, which can stop short of, or run past, the drawn end where walls overlap.
- web-ifc 0.0.81 could not write IfcArcIndex, so arcs are trimmed circles, an older form.

## Setup (all local)
- web-ifc 0.0.81 is in `vendor/web-ifc/`.
- `python3 -m venv ~/.venvs/stroom-ifc`, then `pip install ifcopenshell shapely numpy pytest` (IfcOpenShell 0.9.0.post1; its rule checker needs pytest).
- Bonsai from extensions.blender.org, installed with `BLENDER_USER_RESOURCES=~/.venvs/stroom-ifc/blender`, so your own Blender settings are not touched.

## Not tested
Revit and Archicad (neither is on this Mac). Schema-valid and correct in Blender does not show that walls stay editable there.

## Arches and gaps
- `arches.py file.ifc file.json`: cuts every wall with IfcOpenShell and compares each arched hole with the drawing, at 59 places across and three depths (limit 1 mm). Browser test EL08 writes `out/arches.ifc` and `.json` for it. With a third file, the drawing of the level below (`arches.py two-high.ifc two-high.json two-low.json`, from EL13), it checks the holes that come up from there.
- `gaps.py`: is wall material missing when all walls are taken together? Extra evidence; no limit of `verify.py` was changed. See `docs/ifc/hotel-checks.md`.
