# Shapes: draw anything, then extrude, loft, sweep, turn, cut, repeat

The contract for `feat/shapes` (2026-12-22). A **shape** is one new kind of element, next to walls, stairs and furniture. It is
general: nothing here may know about a tower, an arch or a planter. Everything stays editable, and everything is building data.

The owner is an architect, not a programmer. Success = they draw an outline, pull it up, loft it, sweep it, cut with it, in
the plan and in 3D, without instructions.

## The data
`state.shapes` = `{ [id]: shape }`, absent until the first shape (like `rows`). All lengths are **inches**, in the level's own
space: x = plan cells * 6, y = plan cells * 6 (y runs down the plan, south), z = up from the level's floor.

    shape = {
      id, make: 'extrude' | 'loft' | 'sweep' | 'revolve',
      as: 'mass' | 'floor' | 'roof' | 'wall' | 'column' | 'beam' | 'rail' | 'trim' | 'planter' | 'bench' | 'panel',   // what it is; default 'mass'
      name?, mat?, lock?, hide?,
      at: { o: [x, y, z], u: [x, y, z], v: [x, y, z] },    // the plane it was drawn on: origin and two unit axes at right angles; n = the pull direction
                                                          // default o [0,0,0], u [1,0,0], v [0,1,0], and then n is UP (+z). State one formula for n in solids.js and use it everywhere
      profile: { pts: [{ p: [a, b], mid?: [a, b] }...], smooth?: true },   // closed outline on that plane. mid = a point on the true arc to the next corner. smooth = one closed curve through the points
      holes?: [profile...],
      // extrude
      h,                       // may be negative: the other way
      taper?: 1, twist?: 0,    // the far end's size (0..n; 0 = a point) and turn in degrees, about the outline's centre
      // loft: outlines at distances along n. The first is `profile` at 0
      sections?: [{ d, profile, sharp?: true }...], smooth?: true,       // smooth: the surface curves through the sections. Different numbers of corners are fine (circle to square)
      // sweep: `profile` is the cross-section (a = across the path, b = up), carried along the path, upright (b stays as near to +z as it can)
      path?: { pts: [{ p: [x, y, z], mid?: [x, y, z] }...], smooth?: true, closed?: true },     // corners are mitred
      // revolve: `profile` turned about the plane's own v axis (a >= 0 is the distance from it)
      angle?: 360,
      // the edge can carry a wave (the recipe, instead of hundreds of points): the outline is moved along its own normal by amp * sin(2*pi*n*t + phase), t = the share of its length
      wave?: { n, amp, phase?: 0 },                 // phase in degrees
      // copies. Every number may change from copy to copy
      repeat?: { n, step: [x, y, z], turn?: 0, scale?: 1, phase?: 0, alt?: { scale?, amp? }, own?: { [i]: { dx?, dy?, dz?, turn?, scale?, phase?, amp?, off?: true } } },   // step/turn/phase add up; scale multiplies; alt = every other copy; own = one copy that differs
      cut?: true,              // it is a hole, not a body: taken out of every shape, wall, floor slab and roof on its level that it touches
      only?: [ids],            // a cut that reaches only these
      join?: id                // drawn as one solid with that shape
    }

Ops: `addShape {id, shape}`, `setShape {id, set, label?}` (null removes a key; deep values are replaced whole), `delShape {id}`; `xform` takes
`shapes: [ids]` (move, turn, mirror, duplicate in the plan). `setFlags` works on them. All replay, undo, branch, save, reopen, copy with a level.
Files saved before shapes open unchanged. An op that would give a shape that cannot exist is refused **with the reason in plain words**; the last good shape stays.

## Files
- `src/solids.js` (new, pure, no DOM): `solidOf(shape) -> { v, t } | { say }` in inches, level space, closed, outward (positive `volume`), every triangle with its
  surface number `s` (loft.js), so real edges are drawn and flat pieces of a curve are not. `partsOfShape(shape) -> [{ i, mesh }]` for the copies.
  `shapesOn(state) -> { bodies: [{ id, ids, as, mat, mesh }], cuts: [{ id, only, mesh }], wrong: [{ id, say }] }`: joins done, cuts taken out of shapes. Results kept per shape, so an
  edit to one shape does not remake the others. Also `faceOf(mesh, triangle)` (the flat surface a triangle belongs to: its outline, plane and frame), `outlineOf(profile)` (points with arcs and curves flattened),
  `quantities(mesh)` (volume, footprint, height). It reuses loft.js, csg.js, profile.js. If csg READY is false, everything except cut and join still works.
- `src/model.js`, `src/edit.js`, `src/levels.js`, `src/history.js`: the ops above.
- `src/built.js`, `src/view3d.js`, `src/render.js`, `src/elevation.js`, `src/ifc.js`: drawing them. Plan: cut at the plan's cut height in poché if it passes through, outline if below, dashed if above or a cut.
  3D, section, elevation: from the same mesh. IFC: a real typed product (floor -> IfcSlab, roof -> IfcRoof or slab ROOF, column, beam, railing -> IfcRailing, wall -> IfcWall, panel -> IfcPlate, planter/bench -> IfcFurnishingElement or IfcBuildingElementProxy, mass -> IfcBuildingElementProxy)
  with IfcTriangulatedFaceSet geometry, volume and area quantities.
- `src/shapetool.js` (new): the drawing and pulling logic, apart from the DOM. `src/studio/trays.js`, `studio.js`, `icons.js`: the tray.

## Added 22 December 2026: slope (roofs)
`src/slope.js` is finished and tested (tests/bench/slopes.js, run by tests-shapes.html): `sloped(outline, { holes, pitch, thick, walls })`, `roofOver(walls, { z, pitch, over, thick })`, `outward`. **Do not rewrite it.**
An extrude may have `slope: { pitch, by?: { [edge]: pitch | null }, thick?, over? }` instead of `h`: every edge leans in at `pitch` (rise in 12) until the sides meet in hips, valleys and ridges;
`by` gives one edge its own pitch, null = upright (a gable end); `thick` makes a sheet that thick (a roof), without it the whole body; `over` = eaves past the outline. `at.o` z = the top of the walls.
- **Whoever works on Drawing:** wire it into `solids.js` (solidOf, for make 'extrude' with slope), map it to the shape's plane, keep its surface numbers and its reasons (`say`), and test it.
- **Whoever works on Tools:** Make has a fifth choice, **Slope**. Draw or pick an outline, or pick the walls of a level (their outer outline); pull the ridge up or type the pitch; click an edge to make it a gable or give it its own pitch;
  drag or type the eaves and the thickness. Offer `as: 'roof'` when it has eaves. It gets tests of its own, in plan and 3D.
- **Whoever makes the examples:** example 8 uses Slope. Add example 10, the house of docs/geometry/BENCHMARK-hip-roof-house.md, as far as the tools allow; say what is missing.

## Running the tests
Split a long suite into three lists of test ids and run those at the same time, never more than three: this Mac has 8 cores and 16 GB, and is short of memory. An empty list runs everything.

## Slow joins (22 December 2026)
`solidOf` and `shapesOn` may give a mesh with `rough: true` in the app: it has fewer faces and its copies only stand in each other, and the exact solid is on its way from `src/solids-work.js` (a worker). Then the app recomputes by itself. **Tools:** draw a rough one as it is, never wait for it.
Anything that saves, exports, counts or shows a volume asks inside `exactly(() => ...)`. While dragging, make the draft with the same `solidOf`.

## The tool
One new button in the dock: **Shape** (pick a free key; show it in the keys list and in Find). Its tray, in this order:
1. **Draw**: Rectangle, Polygon (click corners; close on the first; an arc segment is possible), Circle, Curve.
2. **Make**: Extrude, Loft, Sweep, Revolve. 3. **Change**: Cut, Join, Repeat, and what it is (`as`).

Works in the **plan** and in **3D**:
- Draw on the floor, or **on any flat face you point at** (the face lights up). In 3D the pointer finds shapes, walls and slabs.
- Point at a face of a shape and drag it: **push / pull**. An arrow shows on the face; the number shows while you drag; typing a number and Enter sets it. Pull a side as well as the top.
- Loft: pick two or more outlines at different heights, or press Loft on a shape and pull a new outline up, then change that outline. Sweep: pick an outline, then draw or pick the path. Revolve: outline, then angle. Cut: switch a shape to a hole.
- Live preview, snap (6 in grid, ends, middles, and the angles the walls use), Esc steps back one, undo works, every number can be typed.
- Selected: a card with its numbers (height, taper, twist, wave, copies...), each as a value you can drag or type. Corner points can be dragged in the plan.
- Follow the Studio's look exactly: clear glass, monochrome, no emoji, short labels, the existing tray/knob/card components. Phones and tablets: pointer events, so touch works.

## No faking (owner, 22 December 2026). This outranks everything above
**HARD RULE, never compromised: use only what the editor can do. If the editor cannot do it, build that ability into the editor first, then use it.** `__rg.commit` in an example counts as cheating; it is for tests only.
"Certain windows look like extrusions you made. Those are not windows. That is not BIM. Columns should be made with the column tool if they hold weight. Don't cheat."
- A window, door or curtain wall is a **real** one: hosted in a wall, with its opening, frame and glass, made with the Wall and Opening tools (`addWin`, `addDoor`, `kind: 'curtain'`). Never an extruded box that looks like one.
- A wall is a real wall. A column that carries weight is a real column (below). A shape named 'column' or 'wall' is only a shape with a name: allowed for free forms, never as a stand-in in an example.
- A roof is a **Roof**: made by picking walls or drawing an outline, and it keeps pitch, eaves, thickness and each side's own setting as numbers. It follows its walls when they move (`slope.on: [wall ids]`), until somebody lets it go. IFC: IfcRoof with its slab, pitch and areas.
- Examples and benchmarks are made with the tools by real pointer and keyboard. Anything a script had to place is a failed part: list it as missing, do not draw it.
- If a tool does not exist, leave the part out and say so. A picture with a gap is right; a picture with a fake is wrong.

### Column (built: see STRUCTURE.md, which is the contract now)
An element of its own, `state.columns`, not a shape: section (round, square, rectangle, or a drawn profile), size, material, turn, `bears: true`, foot on this level's floor, **top found by itself** at the underside of what it carries (the slab or
the slope of the roof above), an offset at either end. Placed one by one, in a row by spacing or number, and at grid crossings; a row is one rule. It tells what it holds, and warns when it bears and nothing stands on it, or it has nothing to stand on.
Cut in poché in plan. IfcColumn with LoadBearing, profile, material and quantities.

## Rules for the code
- Match the repo: plain ES modules, no new packages, no build step, the same dense style and plain-English comments.
- General rules only. No template shapes and no example shapes inside the app.
- An edit shows in under 0.1 s on a drawing with 30 shapes.
- Tests: `tests-shapes.html` (kernel, same style as tests-walls.html) and `tests/studio/run.py` ids `SH01...` with real mouse and keyboard. Python: `~/.venvs/stroom-e2e/bin/python`. macOS has no `timeout`.
- Do not commit, push, switch branch or touch other checkouts. After a run, put `docs/editor/shots` back with `git checkout -- docs/editor/shots`.

## Built 22 December 2026: shapes in the drawings
- `src/carve.js` is where every drawing asks: `shapesOf(state)` (kept), `bodiesOf`, `cutLevel(state, geo, clearIn)` (what the cuts take out of walls and glass), `slabParts`, `planOf(mesh)`, `footOf(shape)`, `offFoot`.
- A cut reaches its own level only: walls, glass, that level's floor slab, and the roof when it is the top level. `only` may also hold the words `'slab'` and `'roof'`.
- `src/ray.js` points at meshes. `view3d.js` offers a tool `pick`, `ray`, `onPlane`, `along`, `toClient`, `ghost`, `markFace`, `draft`, `arrow`, `onArrow`, `orbit`, `clear`, `frame`, `whole`; all in inches in the level being edited.
- `slope` works in `solids.js`. A loft may begin or end in a single point: a section whose outline has one corner.

## Built 22 December 2026: the tool
`src/shapetool.js` (pointer, keys, snapping, what a drag does), `src/studio/shapetray.js` (its tray), the shape card in `src/studio/card.js`. Dock button **Shape**, key X, in the keys list and Find.
- **An outline waits.** Closing an outline changes nothing yet: the tool holds it in `out`, the tray asks how high, an arrow stands on it in 3D. Pulling, the knob, a typed number with Enter, or the button makes it, as one step in the history. Nothing else does: Esc, **Cancel** in the tray, another way of drawing or another tool lets it go, and nothing is made of it.
- **Typing**: on the drawing a bare number is feet (`9`, `12 x 8`); in a knob or on the card it is inches.
- **Push into a face** of a solid, a wall or the floor makes a cut in that thing only (`only: [id]`); pull out of a solid and it is joined to it.
- One table of numbers per shape, `numbersOf(sh, sec)`, feeds the tray, the card and the 3D drag. Add a number there and it shows in all of them.
- Every change goes through `S.tryOp(op)` while it is dragged (nothing saved, the reason comes back if it cannot be) and `S.commit(op)` once at the end.
- In 3D, Space held or two fingers turns the view. A drag that starts on nothing turns it too, when no way of drawing is on.
- Shapes are drawn by finger too, on a tablet and a phone (since 24 December 2026; `src/finger.js`).
- The Column is built, with beams: `STRUCTURE.md`.
- Tests: `SH21` to `SH69` in `tests/studio/run.py`, by real pointer and keys.

## Built 24 December 2026: what it is made of, what it holds, floors that fit, trees
- **Made of** (`mat` on a shape; the words are in the tray under *What it is*): plain, marble, dark stone, concrete, wood, steel, brass, glass. The look is the one a stair of that material has (`src/stairlook.js`).
- **It holds** (`fill: { mat: 'soil' | 'gravel' | 'water', down }` on a cut): the hollow is filled up to `down` inches below its rim (1 in when nothing is typed). It is a solid of its own (`as: 'fill'`), in every view and in IFC. Deeper than the hollow is refused, with the reason.
- **A floor that fits** (`fit: true`, `src/fitted.js`; what a new floor starts with): drawn right over everything, it is laid up to the foot of a stair, to walls (not across a doorway) and round a planter, and follows them when they are moved. *Right through* turns it off. A drawing from before has no `fit` and is as it was.
- **Trees** (`src/treeform.js`, `trees.js`, `treelook.js`): a tree from the shelf is grown from its kind, height, crown and a seed: trunk, limbs and single leaves. It stands on what is under its trunk, so on the soil of its bed, and grows round the floors, walls, roof and stairs near it. Plan, 3D, section, elevation and IFC (`IfcGeographicElement`, VEGETATION) are of the one tree. In a section and in IFC its leaves are one closed crown. Trees placed before this keep their old look.
- **A soft edge** for an opening in a ceiling (`soft`, inches, on a room that is open to below; `src/softedge.js`): the underside turns up into the opening in a quarter round. It is cut from the slab, stays square where a stair arrives, and runs out softly beside it.
- Tests: `SR85` to `SR88`.

## Built 23 December 2026: Offset
The same outline, a set distance further in or out: `src/shapeoffset.js`, wrapped round the shape tool (`withOffset`), so that `shapetool.js` is as it was. One button in the tray and one key, **O**.
- Pick a shape (or point at a flat face in 3D: the top of a solid, the side of a wall), O, then point or type how far, then how high. Further in, over a solid, it is a hollow in that solid alone; further out it stands by itself. `4in` Enter `3in` Enter is a planter with its bed.
- What comes out is an outline like any other: circles stay circles, straight sides stay straight, a curve drawn through points stays a smooth curve through few points, never more than 1/16 in from the true distance. It is measured from the outline the solid has, not from a rougher picture of it.
- Too far in for the shape to have an inside is said, with how far one can go, and nothing is made.
- Clipper's own offset (`InflatePaths` of the port used here) gives wrong outlines on tight curves and is not used.

## Built 22 December 2026: what belongs together goes together
- **What hangs on a solid** (a hole made for it alone, a piece joined to it; `hangsOn` in `shapes.js`) is moved, turned, copied and deleted with it. What was drawn on a face goes along when that face moves, by the arrow, a knob or a typed number (`carried`). A hole made for a wall goes with the wall.
- **A roof rests on its walls** (`slope.on`, `src/follow.js`): the Roof tool (key J, `docs/geometry/ROOFS.md` step 3) sets it on top of them. Move a wall, or make the storey higher, and the roof goes along in the same step. "Let go of the walls" in the tray ends that, "Rest on the walls" starts it again. Every change is written into the drawing's steps, so an old file replays as it was.
- **Roofs meet** (`src/roofs.js`, `metOf` in `solids.js`, `docs/geometry/ROOFS.md` step 4): sloped roofs of one level that touch are fitted to each other: valleys, no hidden parts, a low one stops at the wall of the house. Parts of a house with walls of their own height get a roof each. `slope.by[e] = { meets: true }` marks a side that runs into another roof.
- **Gables close**: a wall under a roof rises to the underside of that roof (`fitOf` in `carve.js`), and a wall that would stand through it is cut there: in 3D, square on and in IFC.
- **One arrow**, that of the shape on the card. It is taken before anything under it.
- **Pushing a side** stops half an inch short of where the outline would run into itself (`roomFor`).
- **Drawing on a face** takes that face from up to 9 pixels outside its edge, and its corners, the middles of its sides and the sides themselves come before the grid. Off the axes the grid comes before a slanted direction; Shift holds the direction.
- **Two solids that stand in each other** show the line where they meet (`seams` in `carve.js`), though they stay two.
