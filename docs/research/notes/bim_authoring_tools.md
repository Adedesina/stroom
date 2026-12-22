# BIM authoring tools: what makes Revit, Archicad and Vectorworks dependable

Researched 2026-12-22. **[S]** = read only as a search extract, not on the full page. Inferences are judgement. Some pages are for older versions. Stroom's code was not reviewed.

## 1. Families, constraints, levels, hosting, layers and joins

### Takeaway
Four ideas seem to do most of the work: shared types, relationships instead of copied coordinates, hosted openings, and layers with a join priority.

### Cited Findings
- Types in a family share the same parameters with different values. A type change reaches every instance; an instance change stays local. Components are hosted by system-family elements. — [About Families](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-6DDC1D52-E847-4835-8F9A-466531E5FD29.htm)
- System families (walls, floors, stairs) are predefined: you can add types but not families. Loadable families are separate RFA files. In-place families are single-type one-offs. [S] — [Kinds of Families](https://help.autodesk.com/cloudhelp/2014/ENU/Revit/files/GUID-403FFEAE-BFF6-464D-BAC2-85BF3DAB3BA2.htm)
- Families are driven by a skeleton: dimension between reference planes, label the dimension as a parameter, and lock the geometry to the planes. [S] — [Constraining Family Geometry](https://help.autodesk.com/view/RVT/2013/ENU/caas.html?url=caas%2Fvhelp%2Fhelp-dev-autodesk-com%2Fv%2FRevit%2Fenu%2F2013%2FHelp%2F00007-Creating0%2F0027-Creating27%2F0028-Constrai28.html)
- Walls store base and top constraints to levels, plus offsets, or an unconnected height. [S] — [Wall Instance Properties](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-ArchDesign/files/GUID-ED2045E5-90BF-418F-AAD6-3BB1544F34F5.htm)
- Each layer has a function and a priority from 1 (structure) to 5 (finish 2). Higher priorities join first, and a lower one cannot pass through an equal or higher one. Core layers are the exception. [S] — [Layer function and priority](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-Model/files/GUID-1CCD1005-CBDA-4338-8D60-489095D4BB25.htm)

### Inferences
- One "type" record could serve both system and loadable families.

### Gaps
- Project-level constraint conflicts; join overrides beyond Revit's butt, miter, square off and disallow.

## 2. Walls, slabs and roofs

### Takeaway
Most of these tools reduce to a sketch, a layer stack, a sweep and a trim. Revit's limits appear where those do not combine.

### Cited Findings
- A straight wall's rectangular elevation can be redrawn to change its shape or add openings. Attaching the top or base to another element avoids redrawing it when the design changes. [S] — [Revit help](https://help.autodesk.com/view/RVT/2023/ENU/?guid=GUID-E11C1335-5CC2-4001-8563-021E01CCF829) (exact page not confirmed)
- Slanted walls: no miter or square-off joins; the attach target must cover the wall fully from above; vertical doors and windows leave a gap to fix by hand. — [Slanted Walls](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-ArchDesign/files/GUID-717C14D1-91E1-4A95-9DF6-1C46490F705C.htm)
- Tapered walls add more limits: no layer wrapping, and no vertically compound layers once a variable layer is set. — [Tapered Walls](https://help.autodesk.com/cloudhelp/2023/ENU/Revit-ArchDesign/files/GUID-56F550C8-3566-4846-9AA8-076C4C62A5A3.htm)
- Sweeps add a profile along a wall; reveals remove one. [S] — [Sweeps and Reveals](https://help.autodesk.com/cloudhelp/2014/ENU/Revit-LT/files/GUID-75E875FB-C31C-4D02-8500-273CBBA91CB4.htm). Stacked walls share one slant angle across subwalls (Slanted Walls page above).
- Slab shape editing adds points and split lines, but only to flat, horizontal elements. — [About Shape Editing](https://help.autodesk.com/cloudhelp/2024/ENU/Revit-Model/files/GUID-296F9E46-85F9-4E15-9EF2-39411FA44CA3.htm)
- A footprint roof is a closed plan loop with slope-defining edges or slope arrows. An extrusion roof is an open profile drawn in elevation. [S] — [About Roofs](https://help.autodesk.com/cloudhelp/2024/ENU/RevitLT-ArchDes/files/GUID-6B7015B8-A758-4768-A384-DDBB95814D2C.htm)

### Inferences
- One "layered sheet" could cover walls, slabs and roofs: a base surface (plane, slope, curve), an editable boundary with holes, and a layer stack.
- One "profile along path" could cover slab edges, sweeps, reveals, gutters, parapets, cornices, rails and beams.

### Gaps
- No page was found for floor boundary sketches or slab edges. Recalled: floors are closed sketches; slab edges are swept profiles.

## 3. Curtain walls

### Takeaway
A curtain wall is a surface, a grid, and a type for each cell and each line. Corners and non-planar surfaces are the hard part.

### Cited Findings
- Grid lines are automatic or manual and determine where mullions go. Without a grid, the wall is one panel. — [About Curtain Walls](https://help.autodesk.com/cloudhelp/2027/ENU/Revit-ArchDesign/files/GUID-BBC16AF1-88C1-4B2E-A23A-917C3F427E97.htm)
- Type-driven grids are uniform. Irregular ones need manual lines. Removing a grid segment merges the neighbouring panels. [S] — [Grids and Panels](https://help.autodesk.com/cloudhelp/2022/ENU/Revit-ArchDesign/files/GUID-752AF735-E48A-46A4-866E-3B463B73649C.htm)
- Corner mullions come in four kinds (L, V, trapezoid, quad), placed where two curtain wall ends meet. [S] — [Corner Mullions](https://help.autodesk.com/cloudhelp/2014/ENU/Revit-LT/files/GUID-E1096E94-AF39-4F91-982A-D01387A4E5D9.htm)
- In massing, a face is divided by a UV grid and then given a tile pattern. [S] — [Rationalizing a Surface](https://help.autodesk.com/view/RVT/2024/ENU/?guid=Revit_API_Revit_API_Developers_Guide_Revit_Geometric_Elements_Conceptual_Design_Rationalizing_a_Surface_html). Panels come from a separate pattern-based template. [S] — [Pattern Component Families](https://help.autodesk.com/cloudhelp/2014/ENU/Revit/files/GUID-4DCAD19A-DB03-4D9D-B2A6-AE63158970AC.htm)

### Inferences
- Revit appears to have two panelling systems, curtain grid and divided surface. One "divide a face, fill the cells, sweep the lines" tool could replace both, and also cover tiles, cladding, louvres and screens.

### Gaps
- Curtain wall doors as panel swaps: recalled, not verified.

## 4. Windows and doors

### Takeaway
A dependable door is one parameter set that drives the hole, the 3D parts, the plan symbol, the tag and the schedule.

### Cited Findings
- Revit door type properties include width, height, thickness, rough width and height, trim width and projection, door and frame material, wall closure, function, fire rating and IFC operation. — [Door Type Properties](https://help.autodesk.com/cloudhelp/2014/ENU/Revit/files/GUID-29905EE0-3D7D-422E-A627-5A7A8AC34D7B.htm)
- Solids are extrusion, blend, revolve, sweep and swept blend. A void cuts only solids that existed when it was made, unless Cut Geometry is used. — [Solid and Void Geometry](https://help.autodesk.com/cloudhelp/2023/ENU/Revit-Customize/files/GUID-478961FB-DD57-445E-831F-5B83E02F0B78.htm)
- IFC lining data covers lining depth, thickness and offset; threshold; transom; and casing. The entity is deprecated in favour of Pset_DoorLiningProperties. — [IfcDoorLiningProperties](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcDoorLiningProperties.html)

### Inferences
- Minimum set. **Hole:** rough width and height, shim gap, sill, head. **Frame:** depth, face width, reveal (setback from wall face). **Leaves or sashes:** count, division, operation, hinge side, swing side. **Trim:** casing, sill, threshold. **Data:** mark, fire rating, exterior, material, hardware set, U-value.
- Generate the plan symbol from operation and hand.
- A window could be a small divided face: frame lines plus fixed or operable cells.
- Cuts should be explicit relations, not dependent on creation order.

### Gaps
- Not verified: symbolic-line visibility, flip controls, tag and schedule mechanics, head-height behaviour, hardware modelling.

## 5. Escape hatches

### Takeaway
The best hatch lets any shape carry a category, material and properties. The usual cost is lost parameters, joins or live links.

### Cited Findings
- **Revit in-place:** meant for unique geometry, or geometry tied to other project elements. Its types cannot be duplicated, and copying between projects can hurt file size and speed. — [In-Place Elements](https://help.autodesk.com/cloudhelp/2016/ENU/Revit-Model/files/GUID-B63B71A6-E8F2-40C9-9CAC-FFB738C431E4.htm)
- **Revit massing:** elements made from mass faces need a manual Update to Face. Walls and floors then lose sketch edits. [S] — [Update to Face](https://help.autodesk.com/view/RVT/2021/ENU/?guid=GUID-5570AABE-34F0-45B7-B42A-EF3E99309EA5)
- **Archicad Complex Profile:** a custom cross-section extruded as a wall, beam or column. Its structure comes from its building materials. — [Complex Profiles](https://help.graphisoft.com/AC/18/INT/AC18Help/03_1_Elements_Virtual_Building/03_1_Elements_Virtual_Building-35.htm). Offset modifiers move profile edges per instance. [S] — [Offset Modifiers](https://help.graphisoft.com/AC/24/INT/_AC24_Help/040_ElementsVB/040_ElementsVB-65.htm)
- **Archicad Morph:** direct editing of faces, edges and points, with a building material. It has no numeric geometry parameters beyond elevation, its solid operations are permanent, and it must be merged before it joins by priority. — [Morphs](https://help.graphisoft.com/AC/22/INT/_AC22_Help/040_ElementsVB/040_ElementsVB-212.htm)
- Archicad can set IFC type from an element's classification rather than its tool. [S] — [Type Mapping](https://help.graphisoft.com/AC/27/INT/_AC27_Help/121_IFC/121_IFC-35.htm)
- **Archicad Shell:** extruded, revolved or ruled; basic or composite. [S] — [Shell Settings](https://help.graphisoft.com/AC/24/INT/_AC24_Help/140_UserInterfaceToolSettings/140_UserInterfaceToolSettings-5.htm). Like roofs, shells trim other elements associatively. [S] — [About Shells](https://help.graphisoft.com/AC/17/INT/AC17Help/03_Virtual_Building/03_Virtual_Building-214.htm)
- **Vectorworks Marionette:** a node network is wrapped and converted to an object with editable parameters. [S] — [Create a Marionette object](https://app-help.vectorworks.net/2027/eng/VW2027_Guide/Marionette/Step_5_Create_a_Marionette_object.htm)
- In Vectorworks, plug-in objects get IFC entities automatically. Simple hybrid or 3D objects are skipped on export unless IFC data is assigned. [S, 2018] — [Assigning IFC Data](https://app-help.vectorworks.net/2018/eng/VW2018_Guide/IFC/Assigning_IFC_Data_to_Objects.htm)

### Inferences
- Category should be separate from the tool that made the shape. Archicad's classification mapping is the pattern to copy.
- Keep the op history when a shape becomes free, so it stays reversible where Morph is not.

### Gaps
- GDL was not verified. From recall: a parametric script language with separate 2D and 3D scripts per object.
- Whether [Morph conversion](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-235.htm) keeps classification: page does not say.

## 6. Revit freeform limits not to copy

### Takeaway
The pain is mostly special cases, broken links and one-way conversions.

### Cited Findings
- Coverage of the 2020 open letter reports frustration with geometry for manufacture and construction, a mostly single-core engine, and weak IFC exchange. — [AEC Magazine](https://aecmag.com/bim/letter-to-autodesk-aec-customers-demand-better-value/)
- Users report that imported Rhino, SAT or FormIt shapes cannot change category after creation. [S, forum] — [Revit Ideas](https://forums.autodesk.com/t5/revit-ideas/change-category-of-rhino-sat-formit-object-after-creation/idi-p/8563957)

### Inferences: avoid
1. Separate modes and file types for mass, family and project.
2. Tilt or taper that switches off joins, openings or wrapping.
3. Manual updates that discard edits.
4. Category locked at creation.
5. Failures that need a reset instead of a local, explained warning.

### Gaps
- Letter text not read; later Revit fixes not checked.

## 7. How IFC represents this

### Takeaway
IFC already separates meaning, type, geometry and relations. If the JSON graph does too, export stays direct.

### Cited Findings (IFC 4.3)
- A constant-thickness wall uses a material layer set usage, an axis, and a vertical extrusion, optionally clipped. Sloped, varying or Brep walls are still IfcWall, but without that usage. IfcWallStandardCase is deprecated. — [IfcWall](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcWall.html)
- An opening is its own element. IfcRelVoidsElement ties it to one host and IfcRelFillsElement ties the door to it. A Body shape is subtracted; a Reference shape is not. — [IfcOpeningElement](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcOpeningElement.html)
- Doors carry overall size and an operation type, and swing toward the placement's positive Y axis. Handing conventions differ by country and must be mapped. Pset_DoorCommon includes fire rating, IsExternal, self-closing and smoke stop. — [IfcDoor](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcDoor.html)
- A curtain wall aggregates its parts. If it has parts, it must not have its own Body. — [IfcCurtainWall](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcCurtainWall.html)
- Freeform solids: elementary, swept and B-spline faces. — [IfcAdvancedBrep](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcAdvancedBrep.html)
- IfcBuildingElementProxy is for elements with no defined type, not arbitrary elements. — [Proxy](https://standards.buildingsmart.org/IFC/DEV/IFC4_3/HTML/lexical/IfcBuildingElementProxy.html)

### Inferences
- Freeform shapes should export under their real class, with a Brep or mesh body, before falling back to proxy.

### Gaps
- IfcExtrudedAreaSolid's own page and IFC4 differences were not read. Recalled: panels export as IfcPlate, mullions as IfcMember; the page names neither.

## 8. Ranked: what a new tool must have

My judgement from the findings above.

1. **Typed elements, category free of shape.** Type and instance values, material and properties on anything. Otherwise freeform work stops being BIM.
2. **Relations stored as data.** Level, host, attach, align, join, recomputed after every op. This survives design change.
3. **Layered sheet.** Any base surface, editable boundary, holes, and layers that may vary in thickness. Covers walls, slabs, roofs, ramps and ceilings.
4. **Openings as separate elements.** Void and filler, through any sheet at any tilt, with layer return at the edge. Covers doors, windows, shafts, niches, skylights.
5. **Join and trim by priority.** One rule for all sheets at any angle, with a manual override. Drawings and quantities depend on clean corners.
6. **Profile along path, add or cut.** Covers trims, edges, reveals, gutters, frames, rails and beams.
7. **Divide a face, fill cells, sweep lines.** Covers curtain walls, windows, cladding and screens, with computed corners.
8. **Direct push, pull, split and offset on any face or edge.** The Morph-style hatch, but recorded as ops, reversible, and keeping category and joins.
9. **User-made parametric components.** Reference planes, named parameters, simple formulas, and nested use of tools 3, 6 and 7. Users then add features themselves.
10. **Drawings, tags, schedules and IFC from the same graph.** Last only because it depends on 1 to 9.

**Smallest geometry kernel:** sheet, sweep, divide, cut/trim, direct edit. Revolve and blend can be sweep variants. Doubly curved surfaces can come later if the sheet's base surface is replaceable from the start.

**Test before adding a tool:** if a new type or profile on an existing tool can do it, ship a preset.
