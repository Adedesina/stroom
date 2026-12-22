# Geometry integrity: what was wrong, what was done, what is left (21 December 2026)

Local work on isolated copies. Nothing pushed, nothing installed. The original models are untouched.
**Confirmed** = measured here, with the script named. **Assumed** = said so.

## The change in one sentence
3D, section, elevation and axonometric now read one finished solid (`src/built.js`), worked out once from the drawing. Before, each built its own version.
**Two do not read it yet:** the plan is drawn from the same wall outlines the solid is raised from, and the IFC export makes its own pieces so that every wall stays a separate element. Both are checked against the solid, not made from it.

The editable drawing is unchanged: walls, openings, outlines and solids are still what is saved. The finished solid is thrown away and made again after each edit.
If the 3D library cannot load, or anything cannot be joined, the older route is used, as before.

## 1. Root causes (confirmed)
| Seen | Where it came from | What was done |
|---|---|---|
| Unwanted lines where piers meet arch reveals | **Edges, internal faces, continuity.** 3D looked for edges piece by piece, with a rule of 35 degrees. It drew edges between pieces that touch and missed the line where two pieces cross. The pier was also straight between its five outlines, so each outline was a real edge | Pieces are joined first. Each face remembers its designed surface, so an edge is a place where two *surfaces* meet at an angle. "Smooth between" makes one surface through all outlines; "Sharp edge here" keeps an edge at one of them |
| Breaks between parts in Section A-A | **Section generation.** The section was made of strips 1.5 in wide and 12 stacked boxes | The solid is cut by the plane |
| Outlines over each other where two flares meet | **Edges and visibility.** Each opening and solid drew its own outline without knowing about the others | The elevation of a straight wall draws the visible lines of the finished solid. Lines behind something are left out exactly |
| Flat pieces visible on curves | **Tessellation.** 3.75 degrees for every arc, up to 0.15 in off; twisted surfaces were pleated | A curved wall is at most 0.04 in off its curve and an arched opening at most 0.05 in, whatever the size. Pleated stretches get more divisions, only where that helps |
| Drawings that disagree | **Separate routes**, each with its own rules | One solid for 3D, section, elevation and axonometric; IFC checked against it |
| *Found on the way:* plain arches on a level sent the whole level back to the older drawing without a word | **Our new code**: it could not place them. Found because the speed test drew exactly as many triangles as before | Placed; GE15 covers 12 kinds of opening and wall |
| *Found on the way:* a line where a rounded corner runs on into a straight wall | **Incorrect geometry.** Each wall was trimmed square to its own direction, 0.045 degrees apart: a slit 0.01 in wide, half the wall deep | Both are trimmed on one shared line |

### Edges in 3D before the change, in inches 
| Building | Drawn | Wrong | Missing |
|---|---|---|---|
| Corner | 15,777 | 588 | 932 |
| Photographed bay | 40,894 | 27,342 | 2,790 |
| Storefront | 8,876 | 3,108 | 144 |
| Curved wall | 3,695 | 193 | 192 |

No line was hidden by colour or opacity.

Left before, right after: ![3D](pictures/before-after-3d.png)
Before, after, after with "Smooth between": ![Smooth](pictures/before-after-smooth.png)
Left before, right after: ![Section](pictures/before-after-section.png)

## 2. Continuity: G0, G1, G2
| | Means | In Stroom |
|---|---|---|
| G0, position | They touch. An edge is seen | The default between outlines, and "Sharp edge here" |
| G1, tangent | Same direction. No edge, but a highlight can bend | A rounded corner into a straight wall; a solid that goes round it |
| G2, curvature | Same direction and same bend | Inside a "Smooth between" surface, from first to last outline |

**Not offered:** tangent or curvature continuity between a solid and the wall it stands on, or between two solids.

## 3. Manifold: what it solves
| Solves (confirmed) | Does not solve | Needed for that |
|---|---|---|
| Joining and subtracting with a closed result, also for surfaces that almost touch | It has no curves: an arc is flat pieces | Our own rule for dividing curves |
| Removing internal faces | It does not know a smooth joint from an edge | Our surface tags, carried through it |
| Keeping track of which surface a face came from | Rounding an edge (fillet) | Another method; see 8 |
| | Refusing an outline that is inside out | Our checks before it |
| | Exact curves in IFC | A kernel with true curves |

## 4. Drawings
Section, elevation and axonometric on the sheet, looking four ways, one level or all (GE13, GE16). Cut faces are filled; then outlines, edges and curve outlines in falling weight, lighter with distance.

**Checked against another program (confirmed):** the IFC file was opened with IfcOpenShell and cut at 40 places in each building. Largest difference in cut area: corner 0.006 %, bay 0.001 %, storefront 0.021 %, curved wall 0.059 %. A fifth, made for this phase (rounded corner, ledge, smooth bracket): 0.089 %. 200 places in all.

![The same bay cut at six places, its elevation and axonometric](pictures/section-positions.png)

Not distinguished yet: hidden lines (left out, not dashed) and boundaries between materials, because walls have no material yet.

## 5. Corners
Volumes agree with sums by hand for: turns of 30 to 120 degrees inside and outside, a thicker next wall, two and three corners, a rounded corner, a curve into a straight wall (`tests/bench/geo01.py soft`, GE09, GE12, GE14). A later change of radius: the ledge follows.

Refused with the reason: a curve that meets at an angle, walls in line but of different thickness, a free end, a solid longer than the last wall.
**Failed case:** a turn of 135 degrees inside, with a ledge shorter than its own mitre: 1,521 against 1,489 sq in by hand. The solid is closed, but 2 % too large.
**Not supported:** two flares that meet across a corner. The photographed corner is complete except for that.

## 6. IFC
Two different claims. **Read back by an independent reader (IfcOpenShell): yes.** **Opened in Revit, Archicad or another receiving program: not done, not claimed.**

| Kept | Lost |
|---|---|
| Walls, slabs, windows, doors as their own elements with lasting IDs; true arcs for openings in straight walls; volumes | In curved walls the opening is already cut out: the window is there, but moving it elsewhere will not move the hole |
| Solids as separate elements, named | Solids have no class (generic element) and no material |
| Shape of every loft, as a closed mesh | The recipe of the loft: it cannot be edited as outlines elsewhere |

**Why holes in curved walls stay baked in (confirmed):** written as true openings, IfcOpenShell silently lost the hole in 3 of 17 random walls (4 to 8 % too much volume, no error). Cut beforehand, the volume is 1,011.341 against 1,011.359 cu ft.

## 7. Attempts to break it
44 hard cases: near-touching surfaces from 0.001 in, solids 0.06 in thin, a wall 1/4 in thick, flares that cross by 0.1 to 30 in, cuts in cuts, outlines reversed, crossing, empty or inside out, five rotations, up to 8 miles from the origin, storeys of 7 to 40 ft with walls of three heights.
Every result was closed, or refused with nothing changed. Where a sum by hand exists it agrees, within 0.03 cu ft.

The same operations on other things: canopy, tapered column, bench, stair string, gable, niche. **Limit:** a solid must stand on a wall. A free-standing one needs a short wall first. Roof forms and real stairs have no such tool.

## 8. Speed
Median, in ms unless said, old → new, on identical copies, one at a time, headless Chrome. `raw/perf-*.json`

| | corner | bay | round | 262 walls |
|---|---|---|---|---|
| select | 10.9 → 11.7 | 7.4 → 11 | 3.2 → 3.3 | 71.3 → 78 |
| edit (a wall 1 in thicker) | 11.3 → 6 | 7.8 → 11.2 | 3.9 → 4.2 | 86.9 → 77.9 |
| 3D after an edit | 12.4 → 11.4 | 16.6 → 19.9 | 5.7 → 6.9 | 110.4 → 103.1 |
| orbit, one frame | 0.4 → 0.3 | 0.4 → 0.3 | 0.3 → 0.3 | 4.3 → 1.3 |
| triangles drawn | 4516 → 5256 | 9176 → 35636 | 1400 → 5070 | 51450 → 52570 |
| moving the section line | 33.3 → 32.9 | 64.2 → 32.7 | 33.2 → 33.2 | 146.1 → 58.1 |
| memory MB | 45 → 51 | 132 → 128 | 130 → 160 | 130 → 310 |
| IFC file | 370 → 359 | 214 → 399 | 69 → 99 | 788 → 832 |
| open | 22.8 → 22.3 | 16.3 → 23.1 | 4.9 → 6.3 | 187.7 → 222.8 |

- **Live previews** use the edit figure. The section line redraws once per screen refresh, so 33 ms is the floor of this measurement.
- **Memory** moves a lot between runs of the same version (the 262-wall level: 222 and 130 MB with the old one). The new one used more there both times: 302 and 310 MB.
- **Slower:** the photographed bay, because its surfaces have about four times as many triangles: 3 to 5 ms more for an edit, and nearly twice as long for the IFC file.
- **Very large levels:** when the exact solid takes over 40 ms, 3D shows the quick version while the hand moves and the exact one a quarter of a second after it stops. Working it out for 262 walls and 132 openings takes about 125 ms.
- Nothing has to be hidden to keep editing fluent at these sizes. Larger buildings were not measured.

## Checks on the final code
Editor tests 199 of 199 (`raw/editor-tests.txt`), reference buildings 82 of 82 steps (each also undone, redone, saved, reopened and exported), unit checks 269 of 269, random joints 120 of 120.

## 9. How others do it (official help pages)
| Question | Elsewhere | Here |
|---|---|---|
| Joined parts in a section | Revit joins parts that share a face and [removes the edge between them](https://help.autodesk.com/cloudhelp/2015/ENU/Revit-Model/files/GUID-F3D6884F-F1E3-471B-81FB-ECE93D9C2671.htm). Archicad cuts by [material priority](https://help.graphisoft.com/AC/26/INT/_AC26_Help/025_Attributes/025_Attributes-18.htm), then drops the lines between equal materials | Joined unless the end of a wall is set apart. No material priority yet |
| Tangent edges | Rhino's [Make2D](https://docs.mcneel.com/rhino/8/help/en-us/commands/make2d.htm) can draw them or not; it does not draw where two objects cross | Never drawn. Crossings are drawn, because the solids are joined first |
| Edges on curved meshes | Vectorworks uses a [crease angle](https://app-help.vectorworks.net/2026/eng/VW2026_Guide/Rendering1/Shaded_options.htm?agt=index), 70 degrees by default | By surface, not by angle |
| Continuity | Rhino names and [measures G0, G1, G2](http://docs.mcneel.com/rhino/8/help/en-us/popup_moreinformation/continuity_descriptions.htm) | Smooth or sharp for each outline. No measuring tool |

Only the pages' search extracts were read for this table, not each full page.

## 10. What is left
1. **Failed case:** at a 135 degree inside turn, a ledge shorter than its own mitre comes out 2 % too large.
2. The published site cannot load the 3D library until its security rule allows it (owner's decision). It uses the older drawings until then.
3. IFC was read by an independent reader (IfcOpenShell). It has not been opened in Revit or Archicad.
4. At the top edge of the photographed pier the drawn shape itself turns 43 degrees within 2.4 in. That is the outline, not the division.
5. Where pier and reveal almost coincide, two lines run close together. The narrow face between them is real.
6. The elevation of a curved wall still draws each outline by itself.
7. The polygon library (Clipper2, in its JavaScript form) can loop for ever on some very thin slivers. Seen once here, in new code for glass; that code no longer uses it. Wall outlines still do, and have never shown it.
8. Flares across a corner; a class and material for solids; rounding of edges; free-standing solids.
