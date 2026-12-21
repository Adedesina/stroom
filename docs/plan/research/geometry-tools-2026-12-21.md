# General geometry tools: how other programs let people make any shape

Research date: 21 December 2026. Official documentation first.

**How to read the marks**
- **[R]** I read the page. The link is beside the claim.
- **[S]** I saw only a search extract of the page, not the page itself. Treat as probable.
- **[U]** Unverified. From general knowledge or my own inference.
- The arcade recipes are my own assembly of documented tools. **Nobody ran them.** They are [U] as a whole; the tools they use are cited.

---

## 1. One-page answer

**No program has an "arcade flare" tool. Every program gets there with the same short list.**

| Rank | General tool | What it unlocks | Needed for the arcade? |
|---|---|---|---|
| 1 | **Closed outline** of true lines and arcs, still editable after use | Everything else reads it | Yes |
| 2 | **Solid between outlines** (one outline = extrude; two or more = blend/loft), marked *add* or *cut* | Walls, openings, splays, tapers, flares, hoppers | Yes |
| 3 | **Live add / subtract / intersect**, with the inputs kept | Neighbouring flares meeting; any hole through anything | Yes |
| 4 | **2D work on outlines**: offset, union, split by lines and arcs | Frames, mullions, panels, borders, in any outline | Yes |
| 5 | **Profile along a path** (sweep). Revolve is its circular case | Moulded frame round an arch, cornices, curved walls, columns | Only if the frame has a moulded section |
| 6 | **Copy a definition** along a line or path, keeping one source | Repeated bays; change one, change all | Yes, in practice |
| 7 | **Trim by plane or surface** | Sloped tops, clean cut at the street face | Helpful |
| 8 | **Round or bevel an edge** in 3D | Soft arrises | No. Do most of it in the 2D outline |

Tools 1 to 4 plus 6 make the test shape. Tool 5 is the first thing people will miss after that.

**Is "one solid between outlines along a line + booleans + 2D subdivision" the right core? Yes, with six conditions.**

1. **The matching rule is part of the tool, not a detail.** Every program that lofts exposes it: seams (Rhino), vertex connections (Revit), "Paired" or "Smooth" (Archicad), guides (AutoCAD), "alignment by point" (Vectorworks). Without it, results twist.
2. **"Along a line" is too narrow in the long run.** All the programs have a separate sweep along a path. Store a *path* now, even if only a straight one is supported.
3. **Booleans must stay live.** SketchUp's were destructive, and it added live ones in 2027.0. [2027.0 notes](https://help.sketchup.com/en/release-notes/sketchup-desktop-20270) Most of the others already keep the inputs.
4. **Faces need names that come from the recipe** (which cutter, which outline edge), never from an index. Index references break after booleans.
5. **Subdivision needs clipping plus a small-piece rule.** Revit refuses tiny panels, and will not put loaded panel families in non-rectangular cells. So in Revit a door family inside an arched frame needs a rectangular cell. [CurtainWallFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/a3d691c9-5f8f-29ca-cfad-fa1d1d66f203.htm)
6. **IFC cannot carry an arbitrary flare as a parametric solid in IFC4.** The tapered extrusion only accepts the same parametric profile or a scaled copy. [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcExtrudedAreaSolidTapered.md) IFC4.3 has a sectioned solid that could, but reader support is unchecked. Plan on a triangulated body, and keep the recipe in our own file.

**Smallest build:** keep the outlines and ops as the truth, use Clipper2 for 2D, build the blend mesh ourselves (it is simple), and use **Manifold** for 3D booleans (about 240 KB compressed, Apache-2.0). Do not start with OpenCascade: about 4.5 MB compressed at best, and only needed for true 3D edge fillets and exact curved surfaces.

---

## 2. Comparison table

| | Rhino 8 | Revit 2025 | Archicad 28 | SketchUp 2027 | AutoCAD / ACA 2025 | Vectorworks 2025 |
|---|---|---|---|---|---|---|
| Blend two different outlines | Yes, any number: [Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm) | Yes, two: [Blend](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-674E9A83-9743-4470-BB3E-A05E3DEA23A7.htm); 2+ in massing: [Loft form](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-A4BF4130-5D96-4315-8F4B-6FF20B036BC8.htm) | Thin skin only (ruled Shell): [Ruled Shells](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-108.htm) | **No general loft in the pages I read** [U]; nearest is a contour skin: [From Contours](https://help.sketchup.com/en/sketchup/creating-terrain-scratch) | Yes, any number: [LOFT](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-0A041818-2E32-4212-A3D8-CE0361C3D229.htm) | Yes, any number: [Loft, no rails](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Loft_surface_using_no_rails.htm) |
| Control of matching | Seam point, direction | Vertex connections, twist | Paired / Smooth | By hand | Guide curves | Point or percentage, reverse |
| Straight (ruled) option | "Straight sections" | Not exposed in the pages read [U] | By nature | By hand | LOFTNORMALS = ruled [S] | "Ruled" |
| Result is a solid | After capping: [Cap](https://docs.mcneel.com/rhino/8/help/en-us/commands/cap.htm) | Yes | A shell with thickness | If watertight | Mode = solid | "Create Solid" |
| Booleans live? | Yes with History and DeleteInput=No: [Booleans](https://docs.mcneel.com/rhino/8/help/en-us/commands/booleanunion.htm) | Yes, voids: [Cut geometry in a family](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-7C940A08-1F62-465F-89BF-3800E3446FC3.htm) | Yes for Solid Element Operations: [Solid Element Operations](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-327.htm); **no** for Morphs: [Morph booleans](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-255.htm) | Both kinds: [Solid Tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools) | Partly, by solid history: [Composite objects](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-D90ABDE8-7E62-4C4C-8EEB-7BA03430D380.htm) | Yes, nested history: [Solid history](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Editing_solid_object_history.htm) |
| 3D edge rounding | Yes: [FilletEdge](https://docs.mcneel.com/rhino/8/help/en-us/commands/filletedge.htm) | None found; use the sketch [U] | Morph only: [Morph fillet](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-245.htm) | None found in core [U] | Yes: [Fillets and rounds](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-357499AE-7EF5-4228-8DE9-7FA6A8F11C27.htm) | Yes: [Fillet solid edges](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Filleting%20solid_edges.htm) |
| Dividing an outline | Curves and splits, no BIM grid | Curtain grid | Curtain wall scheme | Draw lines on a face | Nested grids | Frame/panel grid |
| Arched outline for the frame | Any | Yes, by editing the profile | Yes, boundary is a polygon | Any | From a sketch with arcs | Height by vertices; arcs not confirmed [U] |
| IFC export of a flare | Plug-in only [S] | BRep or mesh | BREP | Tessellation or Body | Display geometry | BREP option |

---

## 3. What each program does

### 3.1 Rhino and Grasshopper

**Outlines**
- Arcs can be drawn by centre, start point, direction, through-point or tangent. [R] [Arc](https://docs.mcneel.com/rhino/8/help/en-us/commands/arc.htm)
- Point snaps include End, Near, Mid, Cen, Int and Tan. SmartTrack adds temporary guide lines. [S] [SmartTrack](https://docs.mcneel.com/rhino/8/help/en-us/options/modeling_aids_smarttrack.htm)
- Control points can be switched on and dragged on curves. They **cannot** be switched on for joined surfaces; explode or extract first. [R] [PointsOn](https://docs.mcneel.com/rhino/8/help/en-us/commands/pointson.htm)
- CurveBoolean lets you click the regions to keep from overlapping curves. It outputs new outlines. This is a very cheap general tool. [R] [CurveBoolean](https://docs.mcneel.com/rhino/8/help/en-us/commands/curveboolean.htm)
- Offset has sharp, round, smooth, chamfer or open corners. Large offsets on tight curves can double back. [R] [Offset](https://docs.mcneel.com/rhino/8/help/en-us/commands/offset.htm)

**Solids and surfaces**
- Extrude: direction, both sides, to a boundary, and a solid option for closed flat curves. [R] [ExtrudeCrv](https://docs.mcneel.com/rhino/8/help/en-us/commands/extrudecrv.htm)
- Tapered extrude: one draft angle, with sharp, round or smooth corners. [R] [ExtrudeCrvTapered](https://docs.mcneel.com/rhino/8/help/en-us/commands/extrudecrvtapered.htm) One angle all round means it cannot make two unrelated outlines.
- Loft: pick curves in order. For closed curves, move the seam points and flip directions. Styles are Normal, Loose, Tight, Straight sections, Uniform. You can also rebuild or refit the curves first. [R] [Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm)
- If only some loft ends touch, the type is limited to Straight sections, to avoid self-crossing loops. [R] [Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm)
- "SplitAtTangents" decides whether an arch becomes one face or separate line and arc faces. [R] [Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm)
- Sweep 1 has one rail, and warns that sections of the same structure work better. [R] [Sweep1](https://docs.mcneel.com/rhino/8/help/en-us/commands/sweep1.htm) Sweep 2 has two rails, and "Maintain height" stops height scaling with width. [R] [Sweep2](https://docs.mcneel.com/rhino/8/help/en-us/commands/sweep2.htm)
- Revolve turns a profile round an axis. [R] [Revolve](https://docs.mcneel.com/rhino/8/help/en-us/commands/revolve.htm)
- Cap closes flat holes only. [R] [Cap](https://docs.mcneel.com/rhino/8/help/en-us/commands/cap.htm)

**Booleans and how they fail**
- They delete the inputs unless DeleteInput=No, which also allows History. [R] [Booleans](https://docs.mcneel.com/rhino/8/help/en-us/commands/booleanunion.htm)
- On failure Rhino places text dots at the naked edge or bad intersection, with details inside. [R] [Booleans](https://docs.mcneel.com/rhino/8/help/en-us/commands/booleanunion.htm) **Worth copying: point at the place, not just the fact.**
- Documented causes: normals facing the wrong way, control points stacked at the crossing, overlapping (coplanar) surface areas. The fallback is to intersect, trim and join by hand. [R] [Booleans](https://docs.mcneel.com/rhino/8/help/en-us/commands/booleanunion.htm)
- A good crossing should make fully closed loops. One open segment makes the boolean fail. [S] [Boolean FAQ](https://wiki.mcneel.com/rhino/booleanfaq)

**Edges**
- FilletEdge has variable radius and three rail types. A radius beyond the local limit turns the handle red and will fail. [R] [FilletEdge](https://docs.mcneel.com/rhino/8/help/en-us/commands/filletedge.htm)
- History works for the fillet only when it is not trimmed and joined. [R] [FilletEdge](https://docs.mcneel.com/rhino/8/help/en-us/commands/filletedge.htm)
- McNeel advises going from the largest radius to the smallest. [R] [FilletEdge](https://docs.mcneel.com/rhino/8/help/en-us/commands/filletedge.htm) BlendEdge is the curvature-smooth version. [R] [BlendEdge](https://docs.mcneel.com/rhino/8/help/en-us/commands/blendedge.htm)

**Dividing**
- Divide places points or splits a curve by count, length or chord. [R] [Divide](https://docs.mcneel.com/rhino/8/help/en-us/commands/divide.htm) No panel or door object appears in these pages. Users split, offset and extrude.

**Editing and breakage**
- History links inputs to results, so editing a curve updates the loft. [R] [History](https://docs.mcneel.com/rhino/8/help/en-us/commands/history.htm)
- It breaks if you delete a parent, edit or move the child, move both together, or **join** the result. There is a warning option. [R] [History](https://docs.mcneel.com/rhino/8/help/en-us/commands/history.htm)
- Grasshopper keeps the whole recipe as a graph. Loft options are closed, adjust seams, rebuild, refit and type. [S] [Loft Options](https://grasshopperdocs.com/components/grasshoppersurface/loftOptions.html) Geometry reaches the Rhino file by "baking". The official API writes objects into the document. [S] [BakeGeometry](https://developer.rhino3d.com/api/grasshopper/html/M_Grasshopper_Kernel_IGH_BakeAwareObject_BakeGeometry.htm) That a baked copy no longer follows the graph is [U].
- Face and edge numbers come from how the solid was built. A McNeel forum developer reported numbers being reused after a boolean. [S, forum] [forum](https://discourse.mcneel.com/t/tracking-brepface-changes-and-persistent-tracking/211182) The usual advice is to pick faces by a geometric rule, not a number.

**IFC**: not in the core Rhino 8 import/export list; plug-ins add it. [S] [file formats](https://docs.mcneel.com/rhino/8/help/en-us/fileio/_index_of_import_export_file_types.htm) One plug-in covers IFC2x3 and IFC4. [S] [BEAM IFC](https://blog.rhino3d.com/2025/01/beam-ifc-streamlined-ifc-integration-in.html)

### 3.2 Revit

**Outlines**
- Sketch arcs include a tangent-end arc. [R] [Tangent arc](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Model/files/GUID-F2F2382E-F23B-4329-84DB-A4FA2AD1AC16.htm) Splines have control points you add, delete and move. [R] [Modify a spline](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Model/files/GUID-AF0C555A-C4A1-459A-B8FF-C2707995402D.htm)
- A sketch must be closed loops with no crossings. Messages: "Lines must be in closed loops", "Lines cannot intersect each other", "Line is too short". [R] [SketchFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/bd932d45-e417-9d4a-eb34-7974cc4f40ea.htm)

**Solids and voids** (each has a solid and a void version)
- **Blend**: base outline, top outline, depth. Edit Vertices shows suggested connections as switches, plus twist left and right. [R] [Blend](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-674E9A83-9743-4470-BB3E-A05E3DEA23A7.htm)
- **Swept blend**: two profiles and a path of **one segment only**. [R] [Swept blend](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-324EA574-D601-4D41-AB9B-D32B8C73FE1C.htm) The API says one closed loop per profile, and a circle or ellipse must be split. [R] [NewSweptBlend API](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/a2c58574-95a4-594d-d47b-a07db91d9621.htm)
- **Massing loft**: two or more profiles, each on its own work plane. [R] [Loft form](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-A4BF4130-5D96-4315-8F4B-6FF20B036BC8.htm)
- **Sweep**: fails when a tight arc makes the shape cross itself. [R] [Sweeps: best practice](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-49FA096C-B51D-4EFB-98EE-38EDF6AB1741.htm)
- A sweep path with ellipse or spline segments cannot take a profile with curves. [R] [SweepFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/6b87d031-66fd-ff37-0845-81e92c3d8dc1.htm)
- After creation, a blend can be switched between solid and void. [R] [Edit a blend](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-6806DEE3-EE73-453C-8214-4727734069B0.htm) **This is the "add or cut" switch in a shipping product.**

**Cuts**
- A void cuts only what existed before it. Use Cut Geometry for later solids. The "Cuts Geometry" setting can be driven by a yes/no parameter. [R] [Cut geometry in a family](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-7C940A08-1F62-465F-89BF-3800E3446FC3.htm)
- A family can cut walls, floors, roofs and more in the project if "Cut With Voids When Loaded" is on. You then pick host and cutter. [R] [Cut geometry in a family](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-7C940A08-1F62-465F-89BF-3800E3446FC3.htm)
- Messages: "Can't cut instance of ... out of Wall", "Instance(s) of ... not cutting anything", "Elements do not intersect". [R] [CutFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/6bec436a-fefb-b90c-454f-ce494f3b06c5.htm) "Can't create blend." [R] [BlendFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/fa7b70e3-dfe4-4f10-29e7-6d24f9394434.htm)
- Massing forms offer repair: "Reorder Profiles" and "Reset Connections" when a form would cross itself. [R] [FormFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/2d71ddb7-b11f-3d2b-8f8e-c3771b131b7a.htm) **Worth copying: the error offers the fix.**

**Dividing**
- A curtain wall can have any elevation outline: draw it straight, then edit its profile. [R] [Non-linear curtain wall](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-5C1BAC7E-E29A-4134-8EB6-EDE4437B8C36.htm) The profile tools include arcs. **You cannot edit the profile of a wall that is curved in plan.** [R] [Edit wall profile](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-F3B8DD5E-5380-45C1-B0D6-E6B081224E63.htm)
- An embedded curtain wall cuts its host, and the host hole follows the embedded outline. It must be parallel and within 6 inches. [R] [Embedded curtain walls](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-02B10C4F-A66F-462D-8B7A-6BB3C159F0C4.htm)
- Grids can be uneven: number, justification, offset and angle, plus segments removed or restored. [R] [Varied grids](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-B475501E-30BC-4B9D-99F6-83963AC31F98.htm) [Divide a panel](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-C13AC7DE-2F62-45F7-92FA-0C52E49E2668.htm)
- Limits: tiny leftover triangles give "Can't create curtain panel". [R] [Cannot create panel](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Troubleshooting/files/GUID-04F21AE9-B17D-4E6E-8515-C810CCC9DFE4.htm) "Cannot divide curtain grid by grid line" has no work-around. [R] [Cannot divide grid](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Troubleshooting/files/GUID-BE6885D8-9DDB-40AB-81F9-73506D1EA9B1.htm)
- **Loaded family panels cannot be used in non-rectangular cells.** Mullions lose their references when grid lines change order. Corner mullions are not supported on outer boundaries, apart from wall joins. [R] [CurtainWallFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/a3d691c9-5f8f-29ca-cfad-fa1d1d66f203.htm)
- In massing, a surface can be divided by a UV grid, or by chosen levels, planes and curves. [R] [Divide a surface](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-81D9C500-F9CE-462A-AEB7-AA3AEC0C940D.htm) [Divide by references](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-CC7908A4-5952-4D33-BC05-1947C829D5B7.htm) Border tiles can be empty, partial or overhanging. [R] [Border tile](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-A69001D9-5039-4311-BDFC-FD7A7B8E4E39.htm) Odd borders are filled by hand. [R] [Stitch borders](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-F4F7262E-4F48-4A17-AF7F-894EDFE687C7.htm)

**Editing and breakage**
- Reference planes with labelled dimensions become parameters. Autodesk advises locking dimensions so the shape behaves when "flexed". [R] [Dimension reference planes](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-0F8851B7-506E-44EC-8137-C8F11909B7FA.htm)
- Loose constraints may be dropped **without notice**; locked ones raise errors. [R] [About constraints](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Model/files/GUID-91CBCCF3-66D1-496B-80B3-D893065D1A50.htm) **Do not copy the silent part.**
- "Can't keep reference of joined element" is a real failure. [R] [JoinElementsFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/2d7e4353-c24a-38d5-f3aa-3cbc2cb92698.htm)

**IFC**
- IFC2x2, 2x3 and IFC4 set-ups. The IFC4 Design Transfer View "will attempt" advanced BReps in some cases. [R] [IFC export options](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-DocumentPresent/files/GUID-E029E3AD-1639-4446-A935-C9796BC34C95.htm)
- When an element cannot export as an extrusion, it falls back to a generic mesh. [S] [Autodesk support](https://autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Unable-to-force-elements-getting-exported-as-Extrusions-instead-of-Solid-BREPs-in-IFC-Export-from-Revit.html)
- No page I read says a void swept blend survives as a parametric cut. Assume not. [U]

### 3.3 Archicad

**Outlines**
- An edge can be curved by dragging. If it crosses other edges, Archicad "regularizes" it, and may cut the polygon in parts. [R] [Curve an edge](https://help.graphisoft.com/AC/28/INT/_AC28_Help/030_Interaction/030_Interaction-92.htm)

**Solids**
- **Complex Profile**: one section extruded along a wall, column or beam. [R] [Complex Profiles](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-55.htm) No change of section along the length is described there.
- **Shells**: extruded, revolved or ruled. [R] [About Shells](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-100.htm) The ruled shell joins two profiles in any two planes. **Paired** matches nodes one to one, or in proportion if the counts differ. **Smooth** ignores nodes and matches by length. [R] [Ruled Shells](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-108.htm) **This is the clearest matching rule I found. Copy it.**
- **Morph**: free-form; any edge or face can move. There are no numeric shape settings except elevation. [R] [Morphs](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-230.htm)
- **Opening tool**: rectangular, circular or polygonal, through or limited in depth, in any direction. [R] [Create Opening](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-259.htm) It is an extrusion, so front and back match. A flare needs something else.

**Booleans**
- Solid Element Operations are live. Target and operator both stay. An operator can be hidden, but not deleted. [R] [Solid Element Operations](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-327.htm)
- Five types: subtract, subtract with upward or downward extrusion, intersect, add. **The floor plan does not show the result.** [R] [Operation types](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-328.htm)
- Morph booleans are permanent, and a subtract deletes the operators. [R] [Morph booleans](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-255.htm)
- A Morph is not solid if any edge lacks exactly two faces. Its volume then reads zero. "Check Solidity" highlights the bad edges. [R] [Check solidity](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-257.htm)
- Morph fillet defaults to 4 facets. [R] [Morph fillet](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-245.htm)

**Dividing**
- A curtain wall is a base surface, a boundary polygon, and a grid scheme. The boundary frame always follows the boundary. One wall can hold several boundaries sharing one scheme. [R] [Curtain wall components](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-150.htm) **This is the best model for our frame tool.**
- Base surfaces are flat or cylindrical only. [R] [Curtain wall components](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-150.htm) [Curved curtain wall](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-162.htm)
- Schemes offer fixed size, best division or a number of divisions. Leftovers are cut or given their own panel class. [R] [Grid pattern](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-157.htm)
- Rules: a frame must meet another frame at both ends, and must separate two panels. The boundary frame cannot be removed. [R] [Frames](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-151.htm)
- A door goes in by deleting the frame between two panels, then changing the merged panel's type. [R] [Door panel](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-154.htm)

**IFC**: BREP keeps the exact shape but loses parameters. "Parametric" keeps them, but Morphs, Objects and Shells always go out as BREP. Elements in Solid Element Operations can be set separately. [R, Archicad 25 page] [IFC geometry conversion](https://help.graphisoft.com/AC/25/INT/_AC25_Help/121_IFC/121_IFC-37.htm)

### 3.4 SketchUp

**Outlines**
- Four arc tools. An arc is really **segments, 12 by default**. A non-uniform scale destroys the arc. [R] [Drawing arcs](https://help.sketchup.com/en/sketchup/drawing-arcs)
- Offsetting an arc normally gives a curve you cannot edit as an arc. [R] [Offset](https://help.sketchup.com/en/sketchup/offsetting-line-existing-geometry) **Reason enough to store true arcs.**
- A line drawn across a face splits it; erasing the line heals it. [R] [Dividing faces](https://help.sketchup.com/en/sketchup/dividing-splitting-and-exploding-lines-and-faces) This is the simplest subdivision tool of all.

**Solids**
- Push/Pull extrudes or cuts a face. A through cut needs parallel faces. [R] [Push/Pull](https://help.sketchup.com/en/sketchup/pushing-and-pulling-shapes-3d) Follow Me sweeps along a path. [R] [Follow Me](https://help.sketchup.com/en/sketchup/extruding-follow-me)
- The basic Follow Me result must often be redone to change it. The new Procedural Follow Me keeps path and shape editable. [R] [Follow Me](https://help.sketchup.com/en/sketchup/extruding-follow-me)
- "From Contours" skins a set of lines into a triangle mesh, meant for terrain. [R] [From Contours](https://help.sketchup.com/en/sketchup/creating-terrain-scratch)

**Booleans**
- A solid must have no missing faces. Subtract consumes the cutter; Trim keeps it. Order of picking matters. [R] [Solid Tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools)
- Procedural Union, Subtract and Intersect keep the inputs, nest, and can swap order in Entity Info. [R] [Solid Tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools) They are **new in 2027.0**. [R] [2027.0 notes](https://help.sketchup.com/en/release-notes/sketchup-desktop-20270)
- Listed procedures are Copy Along, Follow Me and Solid Tools. **No loft.** [R] [Procedures](https://help.sketchup.com/en/procedural-tools)

**Editing**: components update every copy. After a basic Solid Tool cut you must remake the component by hand to update the others. [R] [Components and Solid Tools](https://help.sketchup.com/en/sketchup/editing-component-solid-tools)

**IFC**: 2x3 and 4, classes by tag, component or material, geometry as "Tessellation" or "Body". SketchUp warns that some entities may not export. [R] [IFC](https://help.sketchup.com/en/importing-and-exporting-ifc-files)

### 3.5 AutoCAD and AutoCAD Architecture (ACA)

- LOFT takes open or closed sections, points at the ends, and either guides or one path. Guides must touch every section. The help says they control how points match. [R] [LOFT](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-0A041818-2E32-4212-A3D8-CE0361C3D229.htm)
- LOFTNORMALS chooses ruled, smooth, normal-to-section or draft angles. It is ignored with a path or guides. [S] [LOFTNORMALS](https://help.autodesk.com/cloudhelp/2018/ENU/AutoCAD-Core/files/GUID-1176E493-3EF5-4FE0-9199-F6EEC132E362.htm)
- Closed curves make solids or surfaces by the Mode option. [R] [Solids from 2D](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-44020C98-A94C-42C9-976B-D032FEF014E6.htm)
- **"Surfaces can be associative while solids cannot."** [R] [Solids from 2D](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-44020C98-A94C-42C9-976B-D032FEF014E6.htm) So a lofted solid does not follow its outlines later.
- UNION, SUBTRACT and INTERSECT record history. Ctrl shows the removed originals. **Only solid primitives can be reshaped with grips**; others can be moved, turned, scaled or deleted. [R] [Modify composites](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-DA931896-12C0-4171-B76D-87BC019420E0.htm)
- You cannot subtract a surface from a solid, or mix meshes and solids. [R] [Composite objects](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-D90ABDE8-7E62-4C4C-8EEB-7BA03430D380.htm)
- Associativity breaks if you edit the surface itself, or move or delete a link. It cannot be added later. [R] [Associative surfaces](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-FD3DA7E4-B1EF-4317-8CBE-4B1AFD9721E8.htm)
- FILLET works on 2D shapes and 3D solids. In 2D there must be room for the radius. [R] [Fillets and rounds](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-357499AE-7EF5-4228-8DE9-7FA6A8F11C27.htm)
- ACA **body modifiers** add to, subtract from, or replace a wall component, using any 3D object. The original can be restored for editing. [R] [Body modifiers](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-627D3D38-5A50-442B-A010-F75ACD337C64.htm) **Any solid can modify a wall. That is the general answer to flared openings.**
- ACA curtain walls: every grid divides one way only. Cells hold another grid, a panel, or a door or window. Widths can vary. [R] [About curtain walls](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-F8BEA145-7C35-4662-B8FE-0C2B08E5A676.htm) [Nested grids](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-CC9B910F-5913-4E7F-BCCB-40CAB029EA2C.htm) **This nesting is the simplest general data structure for subdivision.**
- A sketch with lines, arcs and circles can become a curtain wall. Its custom division cannot then be modified, only replaced. [R] [Curtain wall from sketch](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-DDD5FACA-D8C9-4610-B566-C2C031734B8B.htm) Roof and floor lines are edited by vertices. [R] [Roof and floor line](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-D3AE12BF-C5A1-4763-874F-BF48FF48AE2C.htm)
- ACA IFC export follows the current display configuration. [R] [ACA IFC export](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-4E70F535-6258-49D8-BCBA-041CBE6C0134.htm) The IFC entity used for a body-modified wall is not stated there. [U]

### 3.6 Vectorworks

- Loft (no rail) takes two or more curves, all open or all closed. Options: ruled, closed, create solid, keep curves, reverse, align by point or by percentage. Point alignment is off when a section has no corners. [R] [Loft, no rails](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Loft_surface_using_no_rails.htm)
- Two-rail loft takes **one** section only, and click order can change the result. [R] [Loft, two rails](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Loft_surface_using_two_rails.htm)
- Multiple Extrude joins several 2D objects in stacking order by matching segments. It can twist if the order is reversed. [R] [Multiple extrude](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Multiple_extrude.htm)
- Tapered extrude has a height and one angle, both editable. If it fails, it returns to the last good value. [R] [Tapered extrude](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Creating_a_tapered%20extrude.htm) **Worth copying.**
- Extrude Along Path can scale the profile, only on smooth single curves. [R] [Extrude along path](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Extrude_along_path.htm)
- Add, Subtract, Intersect and Section Solids. Inputs stay editable inside. A mesh must share every edge with one other polygon. [R] [Solid interactions](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Solid_object_interactions.htm)
- "Edit Features" lets you click a face to edit the step that made it. Deform, Taper Face and some Push/Pull modes turn the object into a **generic solid and lose the history**. [R] [Solid history](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Editing_solid_object_history.htm)
- Fillet fails with complex nearby faces, too large a radius, or one edge of a tangent chain. You cannot change the edge set afterwards. [R] [Fillet solid edges](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Filleting%20solid_edges.htm)
- Curtain wall definitions are a **regular repeating grid**. [R] [Curtain wall preferences](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Walls/Curtain_wall_preferences.htm) Extra frames go between two points on existing frames. [R] [Add frames](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Walls_edit/Adding_new_frames_to_a_curtain_wall.htm) Panels follow the frames, and doors fit the selected panels. [R] [Edit panels](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Walls_edit/Editing_curtain_wall_panels.htm)
- Deleted frames can come back when a wall is resized. [S] [Curtain wall grids, 2022](https://app-help.vectorworks.net/2022/eng/VW2022_Guide/Walls_edit/Editing%20curtain_wall_grids.htm?agt=index) **A lesson: store overrides against named cells.**
- IFC 2x3, 4 and 4x3, with an option to export solid operations as BREPs so other programs show them properly. [R] [IFC export](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/IFC/Exporting_IFC_projects.htm)

---

## 4. The arcade bay, step by step

**The shape in general terms**
- Outline A: small arch, at the glass plane. Outline B: bigger arch, at the street face.
- One cut: the solid between A and B, repeated per bay. The wall is a plain box.
- Two neighbours overlap at the street when B is wider than the bay spacing. Subtracting both leaves a sharp curved ridge between them. No special ridge tool is needed.
- The pier widens as it rises because the arch curves away from it. It is a result, not an input.
- If B is *exactly* as wide as the spacing, neighbours touch in a line. That makes a zero-width pier edge. Treat it as a warning: choose a gap or an overlap.
- Let the cut run slightly past the street face, so no two faces lie in the same plane. Extend it with a short straight extrusion of B, not by stretching the flare.
- Keep the same segments in A and B: jamb, arc, jamb, sill. Then matching is one to one.

**Operations used**

| Program | Outlines | Flare | Cut | Repeat | Frame |
|---|---|---|---|---|---|
| Rhino | Line, Arc, Join | Loft, Straight sections, Cap | BooleanDifference | Array | Offset, Split, ExtrudeCrv |
| Revit | Sketch lines and arcs | Void Blend | Cut Geometry | Array family | Curtain wall, Edit Profile |
| SketchUp | Line, Arc | Hand-stitched skin | Procedural Subtract | Component copies | Offset, lines, Push/Pull |
| Archicad | Polygon with arcs | Morph | Solid Element Operation | Multiply | Curtain wall boundary |
| AutoCAD / ACA | Polyline | LOFT, ruled | SUBTRACT or body modifier | Array | Sketch to curtain wall |
| Vectorworks | Curves | Loft, Ruled, Create Solid | Subtract Solids | Duplicate | Extrudes |

**Rhino**
1. Draw arch A on the glass plane and arch B on the street plane. Join each into one closed curve.
2. Loft A to B with **Straight sections**. Line up the seams at the same corner. [Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm)
3. Extrude B a little past the street and union it on. Cap the ends. [Cap](https://docs.mcneel.com/rhino/8/help/en-us/commands/cap.htm)
4. Copy the cutter at the bay spacing.
5. Extrude the wall. BooleanDifference with DeleteInput=No and History recording. [Booleans](https://docs.mcneel.com/rhino/8/help/en-us/commands/booleanunion.htm)
6. Frame: Offset A inward, split by mullion lines, extrude each piece. [Offset](https://docs.mcneel.com/rhino/8/help/en-us/commands/offset.htm)
7. To change it later, edit A or B. Loft, Cap and the booleans are all on the History list, but the **Join command breaks History**, so use BooleanUnion in step 3. [History](https://docs.mcneel.com/rhino/8/help/en-us/commands/history.htm) Whether the whole chain updates cleanly is [U]. Grasshopper is the safer route, because the graph is the recipe.

**Revit**
1. New family that can cut walls. Set reference planes for widths, springing heights and depth. Label the dimensions. [Dimension reference planes](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-0F8851B7-506E-44EC-8137-C8F11909B7FA.htm)
2. Void Blend: sketch arch A as the base, arch B as the top, and set the depth. Check Edit Vertices so corner meets corner. [Blend](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-674E9A83-9743-4470-BB3E-A05E3DEA23A7.htm) (A swept blend adds a path, which a straight flare does not need.)
3. Turn on "Cut With Voids When Loaded". Load, place, then Cut Geometry on the wall. [Cut geometry in a family](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Customize/files/GUID-7C940A08-1F62-465F-89BF-3800E3446FC3.htm)
4. Array the family. Overlapping voids should each cut the wall. Whether Revit accepts every overlap is [U].
5. Glass: a straight curtain wall at the glass plane, profile edited to arch A, with grids and mullions. [Non-linear curtain wall](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-5C1BAC7E-E29A-4134-8EB6-EDE4437B8C36.htm) Automatic embedding only works within 6 inches of the host. [Embedded curtain walls](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-ArchDesign/files/GUID-02B10C4F-A66F-462D-8B7A-6BB3C159F0C4.htm)
6. Panels in arched cells must be system panels; loaded families need rectangular cells. [CurtainWallFailures](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API-MainReference/files/html/a3d691c9-5f8f-29ca-cfad-fa1d1d66f203.htm) Put the door in a rectangular cell below the springing line.

**SketchUp**
1. Draw both arches with the **same number of segments**. [Drawing arcs](https://help.sketchup.com/en/sketchup/drawing-arcs)
2. Join matching corners with lines, and add a diagonal in each four-sided strip (it is usually not flat). Or try From Contours, which is meant for terrain. [From Contours](https://help.sketchup.com/en/sketchup/creating-terrain-scratch)
3. Close both ends. Make it a component. Check it is a solid. [Solid Tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools)
4. Copy it per bay. Procedural Subtract from the wall solid. [Solid Tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools)
5. Soften the strip edges. [Soften edges](https://help.sketchup.com/en/sketchup/softening-smoothing-and-hiding-geometry)
6. Frame: offset the small arch, draw mullion lines across the face, and Push/Pull. [Dividing faces](https://help.sketchup.com/en/sketchup/dividing-splitting-and-exploding-lines-and-faces)
7. To change the arch, the skin in step 2 must be **redrawn**. That is the price of having no loft.

**Archicad**
1. Make the flare as a solid Morph, by shaping its faces. [Morphs](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-230.htm) A ruled Shell has the right surface, but it is a skin with thickness, not a filled block. [Ruled Shells](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-108.htm) Turning elements into a Morph is documented. [Morphs](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-230.htm)
2. Check it is solid. [Check solidity](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-257.htm)
3. Subtract it from the wall with a Solid Element Operation. Hide its layer, do not delete it. [Solid Element Operations](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-327.htm)
4. Copy the wall cutters per bay. The floor plan will not show the flare. [Operation types](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-328.htm)
5. Draw the curtain wall by its boundary on the arch, then set the scheme. [Boundary in section](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-161.htm) Place the door by merging panels. [Door panel](https://help.graphisoft.com/AC/28/INT/_AC28_Help/040_ElementsVB/040_ElementsVB-154.htm)

**AutoCAD / ACA**
1. Draw A and B as closed polylines. LOFT, ruled, Mode = solid. Add guides at corners if it twists. [LOFT](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-0A041818-2E32-4212-A3D8-CE0361C3D229.htm)
2. Plain AutoCAD: SUBTRACT, history on. [Composite objects](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-D90ABDE8-7E62-4C4C-8EEB-7BA03430D380.htm) ACA: turn the solid into a mass element and subtract it as a **body modifier**, so the wall stays a wall. [Body modifiers](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-627D3D38-5A50-442B-A010-F75ACD337C64.htm)
3. Changing the arch means lofting again, because solids are not associative. [Solids from 2D](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-44020C98-A94C-42C9-976B-D032FEF014E6.htm)
4. Frame: sketch with lines and arcs, then apply a curtain wall tool to it. [Curtain wall from sketch](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Architecture/files/GUID-DDD5FACA-D8C9-4610-B566-C2C031734B8B.htm)

**Vectorworks**
1. Draw both arches as NURBS curves. Loft, Ruled, Create Solid, Keep Curves. Align by point at a jamb corner. [Loft, no rails](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Loft_surface_using_no_rails.htm)
2. Copy per bay. Subtract Solids from the wall solid. [Solid interactions](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Solid_object_interactions.htm) Walls are accepted if straight. Whether the result still behaves as a wall is [U].
3. Edit later through the solid's nested history. [Solid history](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Shapes2/Editing_solid_object_history.htm) A loft result is described as a "generic solid", which keeps no history. So changing the arch probably means lofting again. [U, inferred from both pages]
4. Frame: offset and extrude, or a curtain wall if a stepped or peaked top is enough. [Reshaping walls](https://app-help.vectorworks.net/2025/eng/VW2025_Guide/Walls_edit/Reshaping_walls.htm)

---

## 5. IFC: what can carry the shape

Source: buildingSMART's own IFC4.3 repository. The published standard site answered with a bot check, so I did not go around it.

| Entity | What it holds | Since | Can it hold the flare? |
|---|---|---|---|
| IfcExtrudedAreaSolid [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcExtrudedAreaSolid.md) | One profile, one direction, holes allowed | IFC1.5 | No |
| IfcExtrudedAreaSolidTapered [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcExtrudedAreaSolidTapered.md) | Start and end profile, ruled sides, equal vertex counts | IFC4 | **Only if** the end is the same parametric profile, or a scaled, turned or shifted copy |
| IfcSectionedSolidHorizontal [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcSectionedSolidHorizontal.md) | Several sections along a curve, linear between | In IFC4.3; first version not stated there [U] | **Yes in principle**: free outlines need equal numbers of points and edges |
| IfcFacetedBrep [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcFacetedBrep.md) | Flat faces, straight edges | IFC1.0 | Yes, as facets. Strips must be split into flat faces |
| IfcTriangulatedFaceSet [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcTriangulatedFaceSet.md) | Indexed triangles, may be marked closed | IFC4 | **Yes. The safe choice for IFC4** |
| IfcPolygonalFaceSet [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcPolygonalFaceSet.md) | Indexed flat polygons, holes allowed | IFC4 Addendum 2 | Yes |
| IfcAdvancedBrep [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcAdvancedBrep.md) | Exact curved faces | IFC4 | Yes, exactly, but needs an exact kernel |
| IfcBooleanResult [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcBooleanResult.md) | Union, intersection, difference, kept as a recipe | IFC1.5.1 | Yes. Mesh operands must be closed |

- An arch with fixed jamb height and a bigger radius is **not** a scaled copy. So the tapered extrusion usually does not fit. [inference from [source](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/resource/IfcGeometricModelResource/Entities/IfcExtrudedAreaSolidTapered.md)]
- IfcOpeningElement removes its body from the host by an implied subtraction. PredefinedType tells an opening from a recess. [R] [IfcOpeningElement](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/core/IfcProductExtension/Entities/IfcOpeningElement.md) **So a flared opening can be exported as wall + opening body**, which keeps the wall and the void separate and named.
- A filling window or door attaches to the opening. [R] [IfcOpeningElement](https://github.com/buildingSMART/IFC4.3.x-development/blob/master/docs/schemas/core/IfcProductExtension/Entities/IfcOpeningElement.md)
- A curtain wall groups its members and panels under IfcCurtainWall. I listed that page but did not read its detail. [U]
- web-ifc (already vendored) has code paths for all of the above, including the tapered and sectioned solids. [R, source on its main branch] [IfcGeometryProcessor.cpp](https://github.com/ThatOpen/engine_web-ifc/blob/main/src/cpp/web-ifc/geometry/IfcGeometryProcessor.cpp) That shows it parses them, not that it draws each one correctly. Our vendored copy may be older.
- How well Revit, Archicad and others *read* the sectioned solid or a flared opening: not checked. [U] Test before relying on it.

---

## 6. Geometry libraries for the browser

Versions, dates and sizes come from the npm registry and the jsDelivr file listing, read on 21 December 2026.

| Library | Licence | Version (date) | Size | Booleans | Loft | 3D fillet |
|---|---|---|---|---|---|---|
| **manifold-3d** [npm](https://www.npmjs.com/package/manifold-3d) | Apache-2.0 | 4.0.0 (9 Dec 2026) | wasm 602 KB + js 87 KB; **216 + 21 KB brotli** | Yes, guaranteed manifold | **No.** Extrude with scale and twist, hull, warp | No |
| **three-bvh-csg** [npm](https://www.npmjs.com/package/three-bvh-csg) | MIT | 0.0.19 (24 Nov 2026) | js 164 KB, plus three-mesh-bvh 296 KB, unminified | Yes, result not guaranteed | No | No |
| **opencascade.js** [npm](https://www.npmjs.com/package/opencascade.js) | LGPL-2.1-only | 1.1.1 (2020); beta 2.0.0 (Mar 2023) | wasm 65.9 MB; beta 50.3 MB, uncompressed | Yes | Yes | Yes |
| **occt-wasm** [npm](https://www.npmjs.com/package/occt-wasm) | MIT/Apache tooling, LGPL-2.1 with OCCT exception for the wasm | 5.28.0 (15 Dec 2026) | wasm 21.5 MB; about 4.5 MB brotli by its README | Yes | Yes, solid and ruled options, in its [type file](https://cdn.jsdelivr.net/npm/occt-wasm@5.28.0/dist/index.d.ts) | Yes |
| **replicad** [npm](https://www.npmjs.com/package/replicad) | MIT, plus an LGPL kernel package | 1.2.2 (9 Dec 2026) | js 710 KB + wasm 22.5 MB, uncompressed | Yes | Yes, `loftWith` | Yes |
| **clipper2-ts** [npm](https://www.npmjs.com/package/clipper2-ts) | BSL-1.0 | 3.0.1 (17 Dec 2026) | one 122 KB minified module | 2D only | n/a | 2D offset |

**Manifold**
- States its first goal as "guaranteed manifold output without caveats or edge cases". [R] [README](https://github.com/elalish/manifold/blob/master/README.md)
- Input must already be a closed, correctly facing mesh, or the constructor throws. [R] [type file](https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold-encapsulated-types.d.ts)
- It has extrude, revolve, split and trim by plane, slice, project, Minkowski sum and simplify. No loft or fillet call appears in its type file. [R] [type file](https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold-encapsulated-types.d.ts)
- **We write the blend ourselves**: two outlines with matched points, side triangles, two end caps. Pass it as a mesh. Set a face ID per outline edge.
- `faceID` and `originalID` survive booleans, so each result triangle can say which cutter and which outline edge made it. [R] [type file](https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold-encapsulated-types.d.ts) **This is our cure for broken face references.**
- **Version 4.0 changed this silently.** Shapes no longer get an ID unless you call `asOriginal()`, and `faceID` is empty unless you set it. [R] [migration guide](https://github.com/elalish/manifold/blob/master/docs/migrating.md) Most tutorials describe 3.x.
- Built shapes use single precision, about 1.2e-7 relative. Use `Mesh64` for finer. [R] [migration guide](https://github.com/elalish/manifold/blob/master/docs/migrating.md)
- It no longer uses Clipper2. It has its own 2D engine, so vertex order may differ from Clipper2's. [R] [migration guide](https://github.com/elalish/manifold/blob/master/docs/migrating.md)
- WASM objects must be freed with `delete()`. [R] [type file](https://cdn.jsdelivr.net/npm/manifold-3d@4.0.0/manifold-encapsulated-types.d.ts)
- 4.0.0 is 12 days old. Pin it, and run our own checks.

**three-bvh-csg**: calls itself experimental. Inputs must be watertight; results may not be, because of number precision. It points to Manifold for more robust work. [R] [README](https://github.com/gkjohnson/three-bvh-csg/blob/main/README.md) Fine for previews, not for the saved model or IFC.

**OpenCascade family**: exact curved solids, fillets and STEP files. The occt-wasm README warns that not every edge can be filleted, and says to pick edges by geometry, not index. It also needs a recent browser engine. [R] [README](https://cdn.jsdelivr.net/npm/occt-wasm@5.28.0/README.md) LGPL is workable for a separate, replaceable wasm file, but get the licence checked. [U]

**Clipper2 warning**: its author has retired. The project moved to a new repository and will be **C++ only**; other languages depend on third-party ports. [R] [Clipper2 README](https://github.com/AngusJohnson/Clipper2/blob/main/README.md) Our vendored copy still works, but nobody upstream will fix a JavaScript version.

**Vendoring Manifold with no build step** (inferred from its file list and type file; not run)
1. Copy `manifold.js`, `manifold.wasm` and `LICENSE` into `vendor/manifold/`. The package has no dependencies. [npm](https://www.npmjs.com/package/manifold-3d)
2. Import the module by relative path, start it once, then call its set-up function.
3. Keep the two files side by side, and serve `.wasm` as `application/wasm`.
4. Load it only when a shape needs a 3D boolean. Plain upright walls can stay in Clipper2.

---

## 7. What this suggests for our editor

**Data (all as ops, so the replay is the truth)**
- *Outline*: ordered lines and true arcs, each segment with a permanent ID.
- *Solid*: a list of outlines with positions along a path, a matching rule, a role (add or cut), and what it cuts.
- *Subdivision*: an outline, then nested one-way divisions with free spacing. Each cell has an ID and a filling: glass, solid, door, or another division.
- *Copies*: one definition, many placements.

**Matching rule, in order**
1. Same segment count: pair one to one, from a marked start corner. Sample paired segments with the same number of points.
2. Different count: match by share of length, as Archicad's Smooth does, but always keep corners.
3. Let the user drag a corner link, as Revit does. Show the links on screen.

**Refuse, and say where**

| Problem | What to do |
|---|---|
| Outline open or crossing itself | Mark the spot |
| Sections cross, or the flare folds through itself | Offer "reset links" or "reverse" |
| Cut touches nothing | Warn, and keep it |
| Neighbours touch in a line | Warn: choose a gap or an overlap |
| Leftover cell too small | Merge it with a neighbour, or warn |
| Door in a non-rectangular cell | Suggest a transom at the springing line |

On failure, keep the last good shape on screen and keep the user's numbers.

**Suggested order**
1. Outline with arcs + solid between two outlines + cut by Manifold. This alone makes the arcade masonry.
2. Nested subdivision with offset frame. This makes the glazed screen.
3. Definition copies.
4. Sweep along a path, for mouldings and curved walls.
5. Exact kernel only if real users need 3D fillets or STEP.

---

## 8. What I could not read or verify

**Sites that refused or failed**
- The buildingSMART standards site showed a bot check (HTTP 403). I used buildingSMART's public GitHub source instead.
- Two Autodesk pages, a support article and an AEC blog on IFC, returned 403. The support article is known only from a search extract.
- Several Vectorworks pages returned 403, mostly because I guessed their addresses. "Subtract solids", "Creating curtain walls" and "Editing curtain wall grids" (2025) were not read.
- The official Grasshopper Loft page needs JavaScript. Grasshopper facts come from extracts of grasshopperdocs.com, a **third-party** site.
- The OSArch wiki page on Revit and IFC returned 404. It is not used.

**Not verified**
- None of the recipes was run in any program.
- Whether SketchUp or Revit has any built-in 3D edge fillet. I found none in the pages read; that is not proof.
- Whether Vectorworks curtain walls accept a true arc edge.
- How Archicad converts a boundary drawn with arcs into frames. The help says only that it is edited like any other polygon.
- Snapping in Revit, Archicad, AutoCAD, SketchUp and Vectorworks: not studied in detail. Spline tools were read only for Revit.
- Revolve inputs in Revit, AutoCAD and Vectorworks: seen in lists, not read in detail.
- The IFC entity each program writes for a flared cut. Only an actual export will show it.
- The first IFC version with IfcSectionedSolidHorizontal.
- Library speed and accuracy on our shape. No library was installed or run.
- Compressed sizes for opencascade.js, replicad and three-bvh-csg.

**Version notes**: Archicad facts are from version 28, except IFC (25). Revit, AutoCAD, ACA and Vectorworks are 2025. SketchUp pages were updated in late 2026. Newer releases may differ.
