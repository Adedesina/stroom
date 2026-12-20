# Opening editor and distribution: the four answers, and the design (20 Dec 2026)

Benchmark: Sediment's street-level façade, drawn from a blank project with ordinary editor moves. Then a different building.

## What is known about the façade, and what is not

| Fact | Value | Source |
|---|---|---|
| Arch | semicircular, two storeys tall, passes the Level 2 slab line | `floorform/docs/research/sediment-rebuild-notes.md`, SED-15 |
| Bay, pier, crown | 4.1 m, 0.9 m, 7 m above the ground floor | same |
| So: clear width 3.2 m, spring line 5.4 m | 4.1 - 0.9, and 7 - 3.2 / 2 | worked out here |
| Storeys | Level 1 is 177 in (4.50 m), Level 2 is 138 in (3.51 m) | `sediment-tower-corrected.json` |
| Piers already drawn on Level 1 | 18, 35.5 in thick, 4.1 m apart: 10 along High St, 8 more up the west side | same file, measured |
| **Open: 18 arches or 17?** | 18 piers in an L leave 17 bays between them; the notes say 18 arches | the two sources disagree |
| Level 2 slab | touches the glass | the owner, 2026-12-20 |
| **Open: depth of the arcade, reveal, frame** | not written down anywhere found | not invented here |

## The four answers: the opening editor

1. **How is it done today?** Revit: a window family is drawn in a separate family editor, its arc locked to reference planes and driven by
   parameters; or the wall's own outline is changed with *Edit Profile*. A forum answer says an arch height of 0 in breaks the arc, so flat and
   arched heads can't be one thing. Archicad has ready-made arch-top objects, with a separate setting ("Radial") for curved walls. Its free-form
   route is modeling a hole from slabs in plan and saving it as a library part. Users report that its arcs come out as short straight pieces and that its
   newer Opening tool cuts only rectangles and ellipses.
2. **Where is time wasted?** Leaving the building to make the shape; naming parameters before seeing a shape; going back to change it.
3. **What opens up without those conventions?** The shape is a property of the opening, not a library file. Rectangle, segment and semicircle are
   one thing with one handle: pull the crown up and a flat head becomes an arch; push it flat and it is a rectangle again.
4. **Can a prototype show it?** Measured in the app: clicks and seconds from a selected wall to an arch of a given size, against the counts above.
   A fair race against Revit needs a person who knows Revit. We have not done that.

## The four answers: distribution

1. **Today.** Revit's Linear Array copies by spacing or between a first and a last. *Group and Associate* only shows in the family editor in the
   2026 help page found. Equality dimensions space *centrelines*, and a forum thread shows that the end gaps then come out too big.
2. **Waste.** The architect does (length - n × width) / gaps by hand, for each number they want to try, then draws it to see it.
3. **Without it.** Every number that fits is worked out at once, shown as a small picture with its clear gap, and tried on the real building by
   hovering. The chosen rule stays with the openings, so a longer wall asks the rule again.
4. **Prototype.** The brief's own example is the test: 30 m, 3 m arches, half a gap at each end must give 2.00, 1.29, 0.75, 0.33 and 0 m.

## Design

- **An opening keeps its one record** (`wins`), with two new fields. `shape` is `{ k: 'arch', rise }` (inches; none = rectangle, so every saved drawing
  stays byte for byte the same). `fill` is `'glass'` (as now) or `'none'`. `head` is the crown; the spring line is `head - rise`.
  A rise of half the width is a semicircle; less is a segment; more is half an ellipse.
- **One outline function** (`src/profile.js`) gives the opening's true shape (lines and arcs) to the elevation, 3D and IFC. For 3D it is cut into
  upright slices, each with its solid parts above and below. Slices follow the wall, so the same code serves curved walls and any later shape.
- **A row** (`rows`) is the rule: its wall, shape, number, width, how the ends are treated, and what is locked. The openings in it are worked out from the rule
  whenever the wall changes, inside the same op, so undo and replay need nothing extra. One opening can leave the rule ("its own"), and the
  rest keep it.
- **The maths is one pure function** (`src/distribute.js`): lengths in, positions out, no walls and no arches in it. Slats, mullions and
  balusters can call it later.
- **Two-storey openings.** The opening belongs to the level it stands on. Its head may be higher than that level. The levels above are told what passes
  through them, and cut the walls that stand in the same line, the way stairs already open the slab above. Nothing is stored twice. The slab is
  not cut by itself: whether it sits back is the owner's decision.

## Order

1. Elevation, one arch with a crown to drag, a row with live preview, save and reopen, IFC. One wall, one level.
2. Two storeys, entrance, one arch changed by itself, locks and conflicts, round the corner.
3. Ellipse, circle, free outline, reveals and frames, curved walls in IFC.
4. The challenge on Sediment and on a different building, then the scores with their measurements.

Sources: [Revit, linear array](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-683B5686-405B-4B0F-BEBB-465EA61C61D3.htm) ·
[Revit, flat arcs](https://forums.autodesk.com/t5/revit-ideas/flat-straight-arcs/idc-p/10968317) ·
[Revit, even gaps between windows](https://forums.autodesk.com/t5/revit-architecture-forum/set-even-spacing-between-windows-not-centerlines/m-p/11834196) ·
[Archicad, arch tops in curved walls](https://community.graphisoft.com/t5/Modeling/Arch-Top-Openings-in-the-Segmented-Curved-Walls/m-p/677130) ·
[Archicad, custom curved opening](https://community.graphisoft.com/t5/Modeling/Custom-curved-opening-for-a-window/m-p/228907) ·
[IFC, IfcOpeningElement](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcOpeningElement.htm).
Read as search summaries on 20 Dec 2026, not tried in those programs.

## Where it stands after step 2: two storeys (20 Dec 2026)

| Asked for | Measured |
|---|---|
| One arch through two levels | Stored once, on the level it stands on. The wall in line above is cut from it: same place, same height (EL10). Undo, redo and reopening exact |
| Walls above that are reversed, split, shifted up to half their thickness, curved, or drawn twice | The right part is cut in each; a wall square to it, turned or further off is left alone |
| No wall above, or a head inside the floor | Said in red, nothing added or moved (EL11) |
| IFC, one file for each level, measured without Stroom code | Lower level 0.00 mm, upper level 0.04 mm. A crown 2 mm, a rise 60 mm or a place 4 mm wrong is caught |
| On a copy of the hotel, its west wall, 3D on | 0.16 to 0.22 s from pointing to the building showing it. Issue counts on its 13 levels unchanged |

Found on the hotel: spread evenly, every arrangement runs into the piers that already stand there. Rows have to be able to keep to the columns. Built (2026-12-20): `between` on a row, with the spaces read from the columns each time.
On a copy of the hotel: 8 arches up the west side. On the main High St wall 4 of the 6 spaces between the big piers take one. In the other 2 a 24 in column stands in the middle.

Decided by the owner (2026-12-20): two storeys of 15 ft, and the Level 2 floor touches the glass. Built: the slab is cut back to the pane's inner face inside each glazed arch.

Known limit: copying or linking a whole level that has tall arches gives the level above its own copies as well as what comes up from below. The overlap is listed as a geometry issue.

## Where it stands after step 1 (20 Dec 2026)

Works, each with a test that uses the real pointer and keys (EL01 to EL09 in `tests/e2e/run.py`):

| Asked for | Measured |
|---|---|
| Draw an arch, pull its crown | 0.5 in off the pointer. The spring line stays where it is. Undo and redo exact |
| From a selected wall to a row of arches | 3 actions: open the elevation, drag one arch, click an arrangement |
| Arrangements worked out | The brief's numbers: 2.00, 1.29, 0.75, 0.33, 0.00 m |
| Pointing at one shows it on the building | Hotel copy, 3D on: 0.15 s on level 1, **0.4 s on level 3**. The elevation itself does not wait for that |
| A longer wall; one arch by itself; reopening | Rule kept, that one arch keeps its size, saved and reopened the same |
| It no longer fits, or runs into a door, a wall or the slab | Said in red. Two ways out, shown on the building first. Nothing moves by itself |
| IFC, measured without Stroom code (`tests/ifc/arches.py`) | Straight walls 0.04 mm off, curved walls 0.3 mm. A crown 2 mm wrong is caught |

Not done, so no score is given yet:
- A row round a corner, piers or columns that hold their place, distance from a corner as its own lock.
- Circles, ellipses as their own shape, custom outlines, frames, reveals, recessed glass.
- Copying a size from another opening; matching several corners at once.
- The challenge on two buildings, and the scores.
- Nobody but its maker has used it. Whether a first-time user finds it, and how long they need, is not known.

Known limits: in IFC an arch in a curved wall is a fine faceted shape, not a true curve, and so cannot be edited as an arch elsewhere. Not opened in Revit or Archicad.
