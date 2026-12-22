# STUDIO-INTEGRATE-01: the Studio and the geometry work, together (21 December 2026)

Branch `integrate/studio-geometry`, local only: main (c5bbd96) joined with `feat/geometry` (e0d6be4). Main, both source branches and the original models are untouched. Nothing installed, nothing pushed.
Raw results are in [raw/](raw/).

## What was joined

| File in conflict | Main had | Geometry had | Now |
|---|---|---|---|
| `src/analyze.js` | a much faster sun check | solids on walls | both; solids block a way through as walls do |
| `src/app.js` (`fit`) | the drawing fills the window | room for a tall section on the sheet | both |
| `src/elevation.js` | the elevation inside the Studio's Opening tray | outlines, solids, smooth, sharp, the drawing pen | both; the old screen and the Studio use one editor |

What the Studio could not reach before is now in its Opening tray: Draw (any outline), Solid, outlines with depth, Smooth between, Sharp edge here, Round the corner, Openings cut it, depth of the glass, frame, posts, rails, corners, entrance (door size, swing, take out), Only this one, Like the others, Let the row go, and how many levels to show. Find has two new lines: "Section and elevations" and "Solid on a wall".

Four faults found on the way, and fixed:
- **Esc did nothing while a knob was held**, and letting go kept the change. It now goes back. (SP29)
- **Enter on a knob did not open its number.** Main has this too. Digits then pressed shortcuts: a "1" left the elevation. (SP35)
- **The card of a solid offered "Take the glass out"**, which would have turned the solid into a hole. (SP33)
- **Opening a drawing with no site kept the last drawing's streets and buildings on the screen** until a reload. Only the picture was wrong, not the file. Main has this too. (SP41)

## Inventory

*Working* means a test drives it with mouse and keys. SP = in the Studio (`tests/studio/run.py`). Other ids = in the old screen (`tests/e2e/run.py`), same engine. **When only old-screen ids are given, the Studio's own way to it is untested.**

| Tool | State | Where | Evidence |
|---|---|---|---|
| Straight, curved, free walls; kinds; thickness | working | `src/walls.js`, `src/curve.js`, `src/studio/trays.js` | SP02 to SP05 |
| Split, delete | working | `src/edit.js`, `src/studio/card.js` | SP06 |
| Offset, extend, trim | working | `src/app.js`, `src/edit.js` | SP40, E01 to E03 |
| Doors, windows, arches on the plan | working | `src/openings.js` | SP07, SP08 |
| A wall square on; rows; try and Esc; only this one | working | `src/elevation.js`, `src/rows.js` | SP09, SP29, SP30, EL01 to EL35 |
| Choose places along a wall | working | `src/distribute.js`, `src/elevation.js` | SP38, EL30 to EL33 |
| Arch through two storeys | working | `src/openings.js`, `src/levels.js` | SP31 |
| Any outline, corner by corner | working | `src/outlines.js` | SP27, GE01 |
| Solids and cuts through several outlines; smooth; sharp; cut by openings | working | `src/loft.js`, `src/csg.js` | SP26, GE02 to GE16 |
| Round the corner | working | `src/csg.js`, `src/outlines.js` | SP37, GE09, GE12 |
| Entrance, glass depth, frame, posts, rails in glass | working | `src/elevation.js`, `src/outlines.js` | SP28 |
| **Square-on view of a glass, curtain or guard wall** | **missing**, says so | `showElevation` in `src/app.js` | read in the code |
| **Stairs**: straight, quarter turn, half turn | working | `src/stairs.js` | SP10, SP36, SP39, ST01 to ST06 |
| **Curved or spiral stairs** | **missing** | `src/stairs.js` | read in the code |
| **Stair railings and handrails** | **missing**: no code for them anywhere | none | searched `src/` |
| **Guard at a floor edge** | working, as a 42 in low wall. In IFC it is a plain solid railing | `wallKind` in `src/app.js`, `src/ifc.js` | SP04, SP36 |
| **Slab opening for a stair or lift** | working, made by itself; in plan, 3D and IFC | `wellsOf` in `src/app.js`, `slabsOf` in `src/levels.js` | SP36; the hotel's Level 2 slab in IFC has 6 holes for 2 stairs and 4 lifts |
| **Slab opening by hand** | working: enclose it, name the room "Open to below" | `src/spaces.js`, `src/levels.js` | SP36 |
| **Drawing a hole straight on a slab** | **missing**: it needs walls or guards round it | none | read in the code |
| Lifts | working | `src/lifts.js` | SP10, LF01 to LF04 |
| **Stairs and lifts as objects in IFC** | **missing**, the export window says so | `src/ifc.js` | hotel file: `IfcStair` 0 |
| Levels: add, name, go to, whole building, storey height | working | `src/levels.js` | SP15, SP39 |
| Linked levels, slab thickness | untested in the Studio | `src/levels.js`, `src/app.js` | GT03, GT04, SL01 |
| Furniture, turn, copy | working | `src/studio/shelf.js` | SP11 |
| Pick several, group, lock, hide, mirror | working | `src/edit.js` | SP21 |
| Sun, daylight, ways through | working | `src/studio/trays.js` | SP13 |
| Checks | working | `src/analyze.js`, `src/rules.js` | SP14 |
| 3D | working | `src/view3d.js`, `src/built.js` | SP17 |
| Section, elevation, axonometric; one level or all | working | `src/built.js`, `src/render.js` | SP32, GE13, GE16 |
| Undo, redo, history, versions | working | `src/model.js`, `src/history.js` | SP19, the three proofs |
| Save, open, reload | working | `src/app.js` | SP16, SP20, the three proofs |
| IFC, one level a file | working | `src/ifc.js` | SP18, the three proofs |
| Address and lots on a map | untested here: needs the internet | `src/site.js`, `src/lotmap.js` | M01 to M03 |

**Broken: none known** after the four repairs above.

## Three proofs

All in the Studio, with mouse and keys, on copies: `tests/bench/studio01.py`, `studio02.py`. The IFC files are read by IfcOpenShell alone: `studio01_ifc.py`. No Revit or Archicad was used.

| | Sediment, 10 to 8 | Sediment with 36 piers, 10 to 8 | Four rooms, 4 windows to 3 |
|---|---|---|---|
| Point at the number, Esc; hold a knob, Esc | nothing changed, no step | same | same |
| Openings kept | 8 of the same ids, 2 gone | 8 of the same ids, 2 gone | 3 of the same ids, 1 gone |
| Entrances | both kept, same ids | both kept, same ids | none |
| Not cut because a wall or pier stands there | 2 on Level 1 | 4 on Level 1, 4 on Level 2 | 1, until its partition is dragged aside |
| Later edits | height, width | height, width | height, width, partition moved |
| All undone, all redone | exact | exact | exact |
| Saved, emptied, opened | exact | exact | exact |
| IFC: cut in Stroom / in the file | L1 16/16, L2 18/18 | L1 14/14, L2 14/14 | 3/3 |
| Same GlobalId after the edit | 190 of 190 | 214 of 214 | 14 of 14 |
| IFC after opening the saved file | same ids and counts | same | same |

An opening that is not cut is still in the drawing, hatched and marked "not cut". It comes back when what blocks it moves.

**Impossible edits**, on Sediment and on the four rooms: 900 openings, 200 ft wide, 90 ft high, a sill 4 ft under the floor, a row with no opening left for the entrance, a solid past the end of the wall, an outline pulled in past itself, two outlines at one depth. Each is refused, and the plan is exactly as before. The solids and the entrance say why; a knob only shakes its number.

## Full results

| | Result |
|---|---|
| Planner tests, cut off from the internet | **185 of 201**. The 16 others need live lot or map data: C01 to C11, M01, M02, TF01, TF04, TF05 |
| The same tests with the dev server allowed to fetch public map data, run before the last one-line fix (surroundings on opening a file) | 201 of 201 |
| Studio tests | 41 of 41 (25 from main, 16 new) |
| Shape benchmarks | 82 of 82 steps |
| Unit pages | 58, 164 and 47, no failures |
| Random joins | 120 cases, 0 wrong |
| Older row benchmarks | 10 cases run on both this branch and `feat/geometry` untouched: the same, except made-up names and timings. Against the older records two things differ, both on purpose: openings that come back get new ids, and an entrance's door is now in the IFC file |

**Said plainly:** the two runs with map data did reach the internet. The browser was cut off, but the local dev server looks up lots and map tiles itself, for the tests' own public addresses. That was found afterwards; the server is now cut off as well, and every number above without a note is from the sealed run. Opening a saved project looks nothing up.

### Speed and memory, main against the joined branch
In the Studio, middle values of each of two runs, milliseconds.

| | Sediment, main | Sediment, joined | Four rooms, main | Four rooms, joined |
|---|---|---|---|---|
| An edit, on the plan | 100, 102 | 101, 100 | 9.7, 9.4 | 9.2, 9.7 |
| An edit, wall square on | 98, 142 | 125, 122 | 9.6, 9.8 | 10.7, 9.7 |
| An edit, 3D open | 172, 172 | 171, 171 | 10, 10 | 9.6, 9.7 |
| Memory | 37 MB | 38 MB | 16 MB | 17 MB |

After a whole session of edits the Sediment copy held 77 MB. The heaviest made-up case, 262 walls in the old screen, was measured in the geometry phase, not again here: 310 MB, against 130 MB before that work.

## Supported
Straight and curved walls at any angle; rectangles, arches and any outline that does not cross itself; rows on straight walls; solids with two or more outlines; one level or a stack.

## Tradeoffs
- The elevation's own controls were moved into the tray, not made again. One editor to keep right, but the tray gets tall with a solid picked: about 390 of 900 px, and the wall is drawn smaller.
- Lowering a number keeps the openings nearest to their new places, so the two that go are not always the last two.
- The old screen stays (`?old`), because 201 tests drive it.

## Limits
- The table's "missing" and "untested" lines.
- A solid at an inside corner of 135 degrees: its short ledge is 2 % too large. Flares cannot go round a corner.
- The published site would use the older 3D route until its security setting allows the geometry library. That is the owner's choice and nothing was changed.
- The IFC files were not opened in Revit or Archicad.
- Opening another drawing keeps the 3D camera where it was, so a smaller building can start off to one side.

## Next issue
**Stairs that are whole objects**: a railing that follows the flights and the edge of the stairwell, and stairs and lifts written to IFC. Today a stair cuts its hole, and nothing guards the edge or reaches the file.
