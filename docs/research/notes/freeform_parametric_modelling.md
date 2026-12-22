# Freeform and parametric modelling: which verbs Stroom needs

Researched 2026-12-22. **[S]** = read only as a search excerpt, not the full page. **[U]** = unverified: general knowledge or my reasoning, no source read. "Inferences" are my reasoning.

## 1. Core verbs: which are primitive, which derive?

### Takeaway
A few ideas do most of the work: make a curve, turn it into a solid, cut or join, repeat, vary by a rule. Offset, loft and edge fillet look simple but are hard to make reliable.

### Cited Findings
- A Rhino boolean is four steps: intersect, split, delete, join. — [Rhino boolean FAQ](https://www.rhino3d.com/kb/rhino-booleanfaq/)
- SketchUp makes domes and cones by sweeping a profile round a circle (Follow Me). — [SketchUp shapes](https://help.sketchup.com/en/sketchup/modeling-specific-shapes-objects-and-building-features-3d)
- Loft needs its curves in order, with ends matched and closed-curve seams aligned. — [Rhino Loft](https://docs.mcneel.com/rhino/8/help/en-us/commands/loft.htm)
- Rhino deformers include twist and taper (about an axis), bend, flow (curve to curve) and cage edit (a control box). **[S]** — [Deformation guide](https://www.rhino3d.com/docs/guides/modeling/rhino-deformation/), [CageEdit](https://docs.mcneel.com/rhino/9/help/en-us/commands/cageedit.htm)

### Inferences

| Verb | Status | Built from |
|---|---|---|
| Line, arc, spline | Primitive | One mixed "path" type |
| Offset | Primitive | Needs its own algorithm |
| Extrude | Primitive in practice | Mathematically a straight sweep |
| Revolve | Derived | Sweep round a circle |
| Sweep, 1 rail | Primitive | Section carried along a path |
| Sweep, 2 rail | Mostly derived | Loft of sections scaled between two rails |
| Loft | Primitive | Blend between ordered sections |
| Union, difference, intersection, split | One primitive | Cut at crossings, choose pieces to keep |
| Shell | Derived for a constant plan | Outline minus its inward offset; general shell is hard |
| Corner fillet in plan | Derived | Arc inserted in the path |
| Edge fillet on any solid | Hard primitive | Defer |
| Mirror, polar array, array along curve | Derived | "Repeat" with a list of transforms, as in Onshape's [`opPattern`](https://cad.onshape.com/FsDoc/library.html) |
| Twist, taper, cage | Derived | Move points by a rule; for towers, change a value by height |

### Gaps
- No vendor "minimal set" found.

## 2. What "parametric" means, and the three models

### Takeaway
**Parametric** means the model keeps the *recipe* (inputs and steps), not only the result. Change an input and the result is rebuilt.

### Cited Findings
- **Dataflow (Grasshopper):** wired components recompute when inputs change. "Baking" copies geometry into Rhino, where it stops responding to the graph. **[S]** — [Grasshopper Primer](https://modelab.gitbooks.io/grasshopper-primer/content/1-foundations/1-1/3_talking-to-rhino.html)
- **Feature history (Onshape):** when a reference breaks, the feature and later features using that reference fail. Repair shows the last healthy state and can pass a replacement reference downstream. **[S]** — [Onshape Repair](https://cad.onshape.com/help/Content/repair.htm)
- **Direct with light history (Rhino):** editing the input curves updates a loft; editing the loft itself can break the link. **[S]** — [Rhino history guide](https://www.rhino3d.com/docs/guides/modeling/rhino-modeling-history/)
- **Topological naming problem:** FreeCAD named parts by type and number (`Face1`). An edit can renumber them, so a later step grabs the wrong face. The fix gives elements stable names derived from their inputs and modelling history. Limits include growing names and copy/paste. — [Realthunder's design](https://github.com/realthunder/FreeCAD_assembly3/wiki/Topological-Naming)
- Onshape stores a **query**, meaning a description such as "edges created by this operation", not a pointer. It is resolved against the current model; if several things match where one is needed, the first is used. — [FeatureScript modelling](https://cad.onshape.com/FsDoc/modeling.html), [library](https://cad.onshape.com/FsDoc/library.html)

### Inferences

| Model | Strong at | Fails by |
|---|---|---|
| History | Exact later changes | An early edit breaks later steps |
| Dataflow | Many varied copies, one rule | Hard to read; one-off exceptions are awkward |
| Direct | Fast, learnable | Intent is lost; repeated edits by hand |

- For Stroom: **direct on the surface, recipe underneath.** A drag writes an op; the graph rebuilds the result.
- Give every path segment a permanent ID when drawn. Refer to "the outer side made by segment s12 on level 8", never "face 14". When a segment splits, record its children.
- If a reference matches nothing or too much, keep the last good shape, mark the op and ask. Never silently choose.
- Store exceptions as overrides on the rule ("level 14: +0.4 m here"), so regeneration does not erase them.

### Gaps
- FreeCAD's own wiki blocked automated reading. That version 1.0 ships this fix, with some cases left, comes from a search excerpt of [it](https://wiki.freecad.org/Topological_naming_problem).
- Fusion, SolidWorks and Blender documentation was not read. **[U]** Fusion and SolidWorks are history-based; Blender mixes direct mesh editing, a modifier stack and node graphs.

## 3. What makes input precise and learnable

### Takeaway
One loop everywhere: point, see the snap, drag with live preview, type the exact number.

### Cited Findings
- SketchUp labels inferences on hover, such as "Midpoint". Arrow keys lock an axis, or parallel/perpendicular; Shift locks the current direction. The Measurements box shows live length and accepts typed values. — [SketchUp drawing basics](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts)
- Rhino's Gumball puts move, rotate, scale and extrude on one handle. It accepts typed values, copies with Alt, snaps, can be relocated, and aligns to work plane, object, world or view. — [Gumball](https://docs.mcneel.com/rhino/8/help/en-us/commands/gumball.htm)

### Inferences
- Must-haves: axis lock, one handle, one undo per gesture, components ("edit one, change all").
- Default work plane: the active level, or a clicked wall face. Selection depths: object, segment, point.

### Gaps
- Usability studies were not searched for.

## 4. What makes results dependable

### Takeaway
Use one tolerance for the project, require closed solids, check after every op, and say where a failure is.

### Cited Findings
- Rhino's absolute tolerance is the greatest gap that still counts as joined, and it governs approximate results such as intersections. Set it at the start: loosening it later does not repair older objects. — [Rhino tolerances](https://www.rhino3d.com/kb/rhino-faqtolerances/)
- Booleans fail when the crossing curve is not a complete loop, or with coincident edges, coplanar faces, near-tangent surfaces or invalid inputs. `CheckNewObjects` flags invalid objects as they are made; `ShowEdges` finds naked (unjoined) edges **[S]**. — [Rhino boolean FAQ](https://www.rhino3d.com/kb/rhino-booleanfaq/), [closed solids](https://wiki.mcneel.com/rhino/faqclosedsolids)
- A SketchUp solid needs a finite closed volume with no missing faces. — [SketchUp solid tools](https://help.sketchup.com/en/sketchup/modeling-complex-3d-shapes-solid-tools)
- **Browser option:** `manifold-3d` (Apache-2.0 per the [npm registry](https://registry.npmjs.org/manifold-3d/latest)) aims for "guaranteed manifold output", meaning watertight results. — [README](https://cdn.jsdelivr.net/npm/manifold-3d@3.5.4/README.md)
- Its API has 2D offset and booleans, extrude with twist and top scale, revolve, split, slice, hull, warp and a status code. Warp does **not** check for self-overlap. — [type file, v3.5.0](https://unpkg.com/manifold-3d@3.5.0/manifold.d.ts)

### Inferences
- The type file shows no loft, general sweep or edge fillet; Stroom would build those meshes and validate them. Keep true curves in the graph; meshes are disposable output.
- Prefer 2D offsets and booleans per level.
- After each op, check: path closed, no self-crossing, no slivers, glass inside slab, solid closed.
- A useful failure: "Offset of 2.5 m folds over itself here (bend radius 1.8 m)", highlighted, last good shape kept.

### Gaps
- Nothing was run or benchmarked. The latest package is 4.0.0; I read the 3.5.x files, so check for changes.

## 5. How architects make wavy-slab towers

### Takeaway
The tower is a stack of simple slabs whose edge curve changes by level, with a separate, calmer glass line.

### Cited Findings
- Studio Gang extended terraces past the window wall toward views, drew the result like a contour map, and sliced it so each floor got its own perimeter. ENR says 87 floors; cantilevers reach 12 ft. — [ENR](https://www.enr.com/articles/131-getting-a-handle-on-the-curves-of-chicago-rsquo-s-aqua-tower)
- Slab shapes were set out on site with GPS coordinates taken from the CAD files. — [BD+C](https://www.bdcnetwork.com/home/article/55144457/concrete-puts-the-waves-in-aqua)
- A Grasshopper forum thread shows both routes: move points on each floor's perimeter, or make the undulating form first and contour it. — [McNeel forum](https://discourse.mcneel.com/t/need-help-creating-aqua-tower-balconies-with-graph-mapper/205256)
- Practitioners report twisted lofts from mismatched seams or directions, and in-between curves that cross themselves. **[S]** — [loft thread](https://discourse.mcneel.com/t/lofting-problems-twisted-result/172791), [stacked-layer thread](https://discourse.mcneel.com/t/louver-surface-is-tangling-within-itself/112165)

### Inferences: verb-by-verb recipe
My synthesis, not Studio Gang's file.

1. **Draw** the calm glass line as a closed path.
2. **Repeat** it by level, using real floor heights.
3. **Offset** outward by a minimum balcony depth to get the starting slab edge.
4. **Shape** the edge on a few key levels (say 3, 10, 18, 25) by pulling points. Depth can also follow view, sun or a wave.
5. **Vary** between key levels. Store *depth outward from the glass line* at matching positions and blend those numbers. This avoids most seam trouble.
6. **Override** single levels where a neighbour, tree or room needs it.
7. **Extrude** each edge by slab thickness.
8. **Extrude** the glass line from slab top to the next slab's underside. For recessed glazing, offset it inward.
9. **Offset** the slab edge inward for the railing line; **sweep** a rail and **repeat** posts along it by spacing.
10. **Offset and split** the balcony zone for planters; subtract the soil recess; repeat plants.
11. **Check** cantilever limit, minimum usable depth, curve radius against offset, railing continuity, and floor area.

Alternative: **loft then slice** one smooth skin at each level. Quick for massing; local exceptions are harder.

### Gaps
- No source confirmed Studio Gang's software, slab thickness or edge radii.
- Not researched: planter weight, drainage, railing codes.

## 6. Freeform geometry into BIM

### Takeaway
Shape transfers easily; meaning does not. Native elements survive only when sent as a type, level and boundary.

### Cited Findings

| Route in Rhino.Inside.Revit | Keeps | Loses or limits |
|---|---|---|
| DirectShape | Shape, a top-level category, custom values | Not parametric; native walls cannot extend to it; no subcategories; rejected smooth surfaces may become mesh |
| Loadable family | Repeats, counts, schedules, subcategories | Depends on family setup and category |
| Native system element | Built-in parameters, dimensions, hosting, editing without the plugin | Not every shape can be built |

Source for the table: [Rhino to Revit guide](https://www.rhino3d.com/inside/revit/1.0/guides/rhino-to-revit).

- The Add Floor route takes an outline curve, with optional type and level. **[S]** — [McNeel forum](https://discourse.mcneel.com/t/in-place-floor-component/130465)

### Inferences
- A wavy slab can remain a real floor, because it is a flat closed outline plus thickness and level. A double-curved skin may not.
- Stroom should store *meaning first*: `slab {level, edge path, thickness, type}`, with mesh derived. Verbs produce or edit typed elements; "generic solid" is a labelled fallback. The generating rule probably will not survive export; per-level outlines can.

### Gaps
- Revit's accepted curve types and minimum edge length were not confirmed. IFC export was not researched.

## 7. Recommendation: ranked minimal verb set

Inference from the findings above.

| Rank | Verb | Why it earns its place |
|---|---|---|
| 1 | **Draw** a path (line, arc, spline; open or closed) | Everything starts here |
| 2 | **Shape** (move, rotate or scale an object, segment or point; split or round a segment) | One handle replaces many edit tools |
| 3 | **Offset** a path or side | Glass, balconies, railings, walls, planters |
| 4 | **Extrude** (push/pull) | Slabs, walls, glass, massing |
| 5 | **Repeat** (up levels, along a path, round a point, mirrored) | One verb covers every array |
| 6 | **Vary** (any number changes by level, position along a path, or distance to something, through keys) | Turns a stack into Aqua; also gives twist and taper |
| 7 | **Combine** (join, cut, keep overlap, split) | Openings, voids, recesses, trimming |
| 8 | **Sweep** a section along a path | Rails, curbs, domes |
| 9 | **Loft** through sections | Smooth skins and transitions; last because it fails most subtly |

**Compositions**
- Wall = draw + offset + extrude. Shell = offset + combine. Revolve = sweep round a circle.
- Twist = repeat + vary rotation by height. Taper = repeat + vary scale or offset by height.
- Wavy tower = draw + repeat + offset + shape + vary + extrude. Railing = offset + sweep + repeat.

**Limits:** not organic sculpting, general edge fillets or smoothness-matched surfaces. Add those only when a real project needs them.

**Required under all nine:** the section 3 input loop, stable IDs, validity checks.

**Build order:** 1 to 6 first, in 2D per level. They make the wavy, recessed tower; planters need simple 2D cuts. Then 7, 8, 9.

**First test:** a 25-level tower with four key levels and one override. Change the glass line, then add a point to it. Pass if every level updates, the override stays, and any folded offset is reported in place.
