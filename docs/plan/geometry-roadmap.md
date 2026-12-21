# Geometry plan: from cut walls to real form

2026-12-21. **A proposal. Nothing here is built.** Evidence: [PHOTO-01](../editor/photo01/README.md).

## About the research
**Read online on 21 December 2026**, in the official help of Rhino and Grasshopper, Revit, Archicad, SketchUp, AutoCAD and Vectorworks, with a link for every claim: [research/geometry-tools-2026-12-21.md](research/geometry-tools-2026-12-21.md). It also lists what could not be opened or
confirmed. Nobody ran the programs. **The finding:** none of the pages read shows a tool for a flared arcade. Each gets there with the same few general tools: closed outlines, a solid or a cut between outlines, live cutting, dividing an outline, and copies of one definition. The lines marked
"Elsewhere" below were rewritten from it where it covers them, and still say "recalled" where it does not.

## What the engine is today
| Part | Verdict | Why |
|---|---|---|
| Edits as a list, replayed; branches, undo, save (`model.js`, `history.js`) | **Reuse** | New shapes become new kinds of edit, so undo, forks and old files come for free |
| Outline with true arcs: clip, area, facets (`profile.js`) | **Extend** | Already read by plan, elevation, 3D and IFC. Needs: named edges, free drawing, holes, hollows (`clip` says it assumes none) |
| A line to build along, straight, arc or curve (`openings.js frame`, `curve.js`) | **Extend** | Works in plan. Needs height, for paths that rise |
| 2D cutting and joining (Clipper2) | **Reuse** | Does all of framing, and slab edges |
| Rows: members with lasting IDs, own changes, resettled after each edit (`rows.js`) | **Extend** | The only real relationship in the app, and the pattern for the rest |
| Elevation editor: handles, typed sizes, live preview, Esc | **Extend** | Becomes the outline editor |
| "Ask first" bar | **Reuse** | The way to fail safely |
| Upright pieces, wall by wall (`prisms.js`) | **Extend** | Keep for ordinary walls: fast and exact. It cannot say "slanting" or "curved both ways" |
| Level heights and slabs (`levels.js`) | **Extend** | Outside the undo list (fault 1) |
| IFC writer, with its list of what goes and what does not (`ifc.js`) | **Extend** | Add solids that are not straight extrusions |
| **General solids: a closed mesh or surface** | **New** | There is none |
| **3D cutting and joining** | **New** | The vendored `web-ifc` serves the IFC side; it is not used for modelling |
| **Lasting names for faces and edges** | **New** | Only whole objects have IDs |

## How everything stays editable
1. **The recipe is stored, never the mesh.** For example: "from outline P1 at the glass to outline P2 at the face, along this line, cut from wall W". The solid is worked out again from it.
2. **Names, not positions.** Each corner and edge of an outline gets an ID when drawn. If an edge is split, one half keeps the ID and the other gets a new one (the rule already used for openings). If a named edge
   goes, what pointed at it is shown as broken and keeps its last good shape. It never jumps to a neighbour.
3. **Changes run one way.** Outline → solid → cuts → softened edges → frames → drawings and IFC. Only what depends on the change is worked out again. A link that would make a circle is refused, with the reason.
4. **The person decides.** A link is an edit you can see, break and undo. Nothing is linked by guessing.
5. **Safe failure.** A shape that cannot exist (self-crossing, too small a radius) is not made: say why, mark where, keep the last good one.

## Speed on large projects
Measured on this Mac on a copy of the Sediment tower (13 levels, 6,413 pieces):

| Work | Time |
|---|---|
| All pieces of the building | 2.9 ms |
| Solving the walls of one level | 4 to 27 ms |
| Full analysis of one level | 19 to 92 ms |
| Whole building shown in 3D, first time | about 1.1 s |

So the pieces are cheap; analysis and drawing are not. **Aims, not promises:** under 16 ms a frame while dragging one shape, under 100 ms after letting go, no freeze over 200 ms. By: working out only what changed;
keeping finished solids by their recipe; drawing 80 equal bays from one solid; coarse curves while dragging and fine after; 3D cutting in the background. Each stage must show these numbers on the tower before it counts as done.

## The order
Your order of importance is kept, with two moves, because of what depends on what. **Links (your 6) come second in a small form**, because a flare needs its two outlines to follow the glass and the face. **Framing (your 5) can come right after**, because it needs only outlines and links, not solids.

```
0 Repairs → 1 Outlines → 2 Links ─┬→ 3 Framing ───────────────────────┐
                                  └→ 4 Solids → 5 Cutting → 6 Edges ──┴→ 7 Identity and material
```
Each stage carries its own IFC. Stage 7 is the common part.

### 0. Repairs
| Order | Repair | Why here |
|---|---|---|
| 1 | Storey height, slab thickness and name go into undo | Cmd+Z removes a different edit from the one meant: work can be lost |
| 2 | A typed distance always moves the opening, or says why not | It fails in silence |
| 3 | No roof over a low wall on an open terrace | Wrong geometry on screen and in area |
| 4 | Glass wall on a higher level shown at its true height | Wrong geometry on screen |
| 5 | The IFC window says when it cannot open; find the cause | Seen once |
| 6 | Openings in line follow each other | Needs links, so it is **the first proof of stage 2**, not a patch now |

### 1. Outlines: draw, edit, point at
Free outline of lines and arcs in the elevation, for openings first, then slab edges and pier sections. Handles, typed sizes, saved and reused by name, or made one of a kind.
**Elsewhere (recalled):** Revit sketch mode, closed loops only; Archicad Profile Manager, with stretch zones; AutoCAD Architecture profile definitions; Rhino and Grasshopper use any curve; SketchUp any face; Vectorworks reopens the outline inside the object.
**Prove on:** the reference arch / a storefront head with a raised middle / a self-crossing outline, refused.

### 2. Links
"Same outline as", "this far inside", "crown this far under the slab", "in line with". Rows move onto the same mechanism, unchanged for the user.
**Elsewhere (recalled):** Revit hosts, locks and reference planes; Grasshopper's graph; Rhino History, which breaks when the result is edited; AutoCAD Architecture anchors; SketchUp mainly components.
**Prove on:** glass follows the outer arch / unequal bays under a rising storey / a circle of links, and a deleted target.

### 3. Framing: divide any outline
Edge frame, posts, rails, panes and doors in any closed outline, by number, by distance or one by one. Each part has an ID and can be changed or removed. The curtain wall becomes one use of it.
**Elsewhere ([table and links](research/geometry-tools-2026-12-21.md)):** Revit curtain grid; Archicad curtain wall scheme; AutoCAD Architecture nested grids; Vectorworks frame and panel grid; SketchUp and Rhino by drawn lines and splits.
**Prove on:** the arched glass with uneven posts and doors / a rectangular storefront / panes too small to exist at the foot of an arch. IFC: members, plates, and a real door.

### 4. Solids: extrude, sweep, loft, changing section
One operation: *outlines at places along a line*. Two equal ones make an extrusion, one along a path a sweep, different ones a loft or a changing section. Add or cut. The corners that belong together are shown and can be changed.
**Elsewhere ([table and links](research/geometry-tools-2026-12-21.md)):** Rhino, AutoCAD and Vectorworks loft any number of outlines; Revit blends two; Archicad's ruled shell makes a thin skin only; no general loft was found in SketchUp's own pages.
**Prove on:** the flare from glass to face / a rectangular splayed reveal, and a tapering column / outlines with different numbers of corners, and one that shrinks to nothing.

### 5. Cutting and joining
Any solid cuts or joins others and stays a separate, editable thing.
**Elsewhere ([table and links](research/geometry-tools-2026-12-21.md)):** live in Revit (voids), in Archicad (Solid Element Operations, but not between Morphs) and in Vectorworks; in Rhino with History on; partly in AutoCAD; both kinds in SketchUp.
**Prove on:** neighbouring flares meeting under the ledge / a slanted shaft through three slabs / faces exactly touching, and a cutter that misses.

### 6. Softened edges
Rounds and bevels on named edges, one radius first, then changing. Smooth joins between surfaces last. **The hardest stage and the least certain**: corners where three rounds meet may not all be possible with a mesh library.
**Elsewhere ([table and links](research/geometry-tools-2026-12-21.md)):** Rhino, AutoCAD and Vectorworks round 3D edges; Archicad only on Morphs; none was found in Revit or in SketchUp without an extension.
**Prove on:** pier edge into flare / a rounded ledge edge round a corner / a radius too large, refused.

### 7. Identity, material, BIM
A shape says what it is (pier, reveal, ledge) and what it is made of. That goes to IFC class, name, material and lasting ID.
**Elsewhere (recalled):** Revit categories; Archicad classifications and building materials; AutoCAD Architecture property sets; Vectorworks records; Rhino and SketchUp need add-ons or tags.
**IFC (recalled, to check against the standard):** straight extrusions and some sweeps stay parametric. Lofts, cuts and rounds mostly go as closed meshes. **They look right in other programs but will not be editable there as recipes.**

## Where it stands (21 December 2026, not released)
| Stage | State |
|---|---|
| 0 Repairs | Done, 1 to 5 |
| 1 Outlines | Done for openings, for further outlines in the wall's depth, and for solids on a wall. **Not yet:** slab edges, pier sections, outlines saved by name |
| 2 Links | In part: every further outline, the glass depth and the frame follow the opening; a row keeps all of it. **Not yet:** links between separate objects |
| 3 Framing | Edge, posts and rails anywhere, a pair of doors. **Not yet:** bent or slanting bars, a different infill for each pane |
| 4 Solids | A cut or a solid between any outlines at any depths, in straight and curved walls. The same tool made the photographed bay, a splayed storefront and a tapering column (`tests/bench/geo01.py bay`, `shop`). Between outlines the surface is straight, so a curved fan needs several. **Not yet:** a smooth curve between outlines, along a path (sweep), a solid with no wall |
| 5 Cutting and joining | Flares that run into each other, a solid cut by the openings of its wall, a solid that turns a corner (`tests/bench/geo01.py corner`, GE07 to GE10), by Manifold. **Not yet:** joining or cutting any two solids by choice, a solid round a corner with a curved wall, flares that meet across a corner; the part of a solid that has gone round a corner is not drawn in the other wall's elevation (plan, 3D and IFC have it). **On the published site** the rule `script-src 'self'` in `vercel.json` stops the browser from compiling Manifold, and web-ifc as well (tried here with those exact headers); `'wasm-unsafe-eval'` lets both load. Owner to decide |
| 6 Softened edges | **Not started.** In the flat outline: any bend |
| 7 Identity, BIM | Shapes go to IFC as they are. **Not yet:** material, colour, a class for a solid (it is a generic element) |

## Every stage is done only when
It is shown in the real editor on its three cases, plus: a later edit, a refused shape, cancel, undo, redo, save, reopen, IFC read back with the point check, the speed numbers, all tests and earlier benchmarks passing, no tolerance relaxed, and its limits written down. No arch tool, no façade template, no project's name in the code.

## The one new piece of infrastructure
Solids that meet need a 3D library (stage 5). Stage 4 can start without one: a flare that stays inside its wall is two outlines and the surface between them.

| Choice | For | Against |
|---|---|---|
| **Manifold** 4.0.0 (Apache 2.0, about 240 KB compressed) **first choice, to be tried** | Fast, always gives closed solids, tracks where faces came from | Meshes only: arcs become short flats, rounds are hard |
| OpenCascade builds (LGPL, 4.5 MB compressed or more) | True curves, real fillets, better IFC | Large and slow to load; fails less predictably |
| Our own | No new dependency | Hard to make reliable. Not advised |

A trial of the first two, on the same flare and the same corner, decides. It needs a download, so **it needs the owner's yes**, and is only needed before stage 5.

## After this: the audit of existing elements
Stairs first: genuine object, procedural approximation or rigid template? **First reading of the code, not the audit:** a stair stores its foot, direction, width, tread, shape and turns; everything else is worked out. The shapes are straight, L and U.
No single flight or landing can be changed, there are no winders or curves, and stairs are left out of IFC. That points to a *procedural approximation*. The audit must try to prove it wrong in the editor.
