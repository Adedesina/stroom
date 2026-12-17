# Wall joining: before and after (v0.4, 2026-12-17)

## What was wrong (root cause)
Before v0.4 a wall was only a row of grid edges. The plan painted each wall as its own rectangle, and 3D stood a separate box on each one. Junctions did not exist as an idea in the code, so:
- an L left a notch at the outside corner (two rectangles, each stopping at the centreline);
- a T and an X were two boxes painted over each other: overlapping solids, and seams in 3D;
- walls could not be angled, curved, or given their own thickness or height.

`before-plan.png` and `before-3d.jpg` show this.

## What it does now
`src/walls.js` turns the authored walls into evaluated geometry on every change:

1. **Reference path.** Each wall's centreline is straight or an arc (`bulge`).
2. **Detect.** Ends that meet make an L (or a straight run). An end on another wall's body makes a T. Centrelines that cross make an X.
3. **Resolve.**
   - Mitre cuts along the line through the two face intersections.
   - Butt: the running wall goes to the far face, and the other wall is cut by it.
   - A T stops on the host's face: straight, angled or curved.
   - An X cuts the newer or thinner wall.
   - A shell wall always wins.
4. **Evaluate.** Each wall's outline is built exactly (on an arc, its faces are true concentric curves), then:
   - the join cuts are applied;
   - doors and windows are cut;
   - any leftover shared area is removed by priority;
   - neighbours are welded so they share boundary points exactly.
5. **Plan and 3D from the same rings.** The plan fills the union of the outlines, so there are no lines inside the poché. 3D extrudes each wall's own outline to its own height.

Authored walls are never changed by joining: they stay straight lines with their own ends, settings and id. Only the evaluated outline changes. Moving, turning or curving a wall carries the walls joined to it:
- an end joined at a corner follows;
- an end teed into a wall slides along its own line.

Each wall end can be set to **auto, mitre, butt or off**.

### Library
Clipper2 does the polygon booleans. It is the established library for this job. Stroom uses its pure JavaScript port, `clipper2-js` 1.2.4 (Boost licence), vendored as `vendor/clipper2.js`.

| Option | Why not |
|---|---|
| The WASM build | Needs `unsafe-eval` in the site's security policy. |
| Manifold or Replicad | Not needed: walls are vertical prisms, so exact 2D booleans plus extrusion are already exact in 3D. |
| Graphology | Not needed: the join graph is small enough for a map. |

No other dependency was added.

### Tolerances
These are separate, as the brief asked:

| Tolerance | Value | What it governs |
|---|---|---|
| Snapping | 10 px on screen | Cursor capture |
| Join detection | 0.02 cell | About 0.1 in |
| Geometric | 0.001 cell | |
| Weld | 0.0005 cell | |

## Tests (executed, `tests-walls.html`)
94 checks in 16 groups. **All pass.**

Every check measures geometry with numbers:
- the overlap area between every pair of walls;
- the corner count of the joined outline;
- where each trimmed end lands;
- the radius of points on curved faces;
- 3D solid volume = plan area × height;
- 3D footprint corners = plan corners;
- deep-equal geometry after undo, redo, and a save-and-reopen.

| Test | Result | Key measurement |
|---|---|---|
| W01 L | pass | 1 outline, 6 corners, overlap 0 |
| W02 T | pass | 8 corners; partition stops at y = 10.375 (the face), even when drawn short |
| W03 X | pass | 12 corners; loser split in 2; area adds up exactly |
| W04 angles | pass | 50° L: 6 corners. 35° T stops on the face along its whole width. Angled X: 12 corners. |
| W05 curve | pass | T end on the curved face (r = 18.431 vs 18.438). Both curved faces are smooth: 50 of 50 corners on R ± t/2. |
| W06 thickness | pass | 12 in + 4.5 in L: 6 corners. Thick tee on a thin wall. 8 in × 3 in X. |
| W07 heights | pass | Every solid's volume is exact (0.0000 % error); 96 in and 60 in walls; exposed end drawn |
| W08 room | pass | Outline is a ring with a hole, 4 + 4 corners, found as a 75 sf room |
| W09 move | pass | Moving, turning and curving a wall: the tee and corner follow, and the outline stays single |
| W10 delete | pass | The tee becomes a plain wall with square ends and does not jump |
| W11 join off | pass | Square end, seam drawn, doesn't follow; turned back on, it joins |
| W12 2D = 3D | pass | Sample, room and curved scenes: 3D footprint = plan corners, one solid set per wall |
| W13 identity | pass | Each point in a junction belongs to exactly one wall |
| W14 undo/redo | pass | Geometry hash identical after undo, redo and a new edit |
| W15 save/reopen | pass | JSON round trip gives identical rings and joins; a v0.3 project opens and joins |
| Performance | pass | Sample plan 2.7 ms per frame (median); 16 walls with 64 crossings in 6 ms |

The older suite, `tests.html`, still passes too.

**Checked in the real editor with the mouse:**
- drew a T off a wall, an L down to the outer wall, and an angled wall from a corner, and each snapped and joined;
- set the thickness to 8 in and the height to 42 in from the inspector;
- curved a wall;
- opened 3D.

`after-3d.png` shows the result.

## Rubric (0–5 each, from the tests above)
| Criterion | Weight | Score | Why |
|---|---|---|---|
| Geometric accuracy | 30 % | 5 | Exact face positions, zero overlap, exact volumes |
| Auto-join while drawing | 20 % | 4 | Snaps and joins checked with the mouse. The live preview is drawn by the same solver, but it was not captured as its own image. |
| Junction coverage | 15 % | 4 | L, T, X, any angle, straight to curve, thickness, height. Curve-to-curve junctions are not tested. Doors are only on straight, square walls. |
| Regeneration | 15 % | 5 | Move, turn, curve, delete, join on/off, undo and redo |
| 2D/3D consistency | 10 % | 5 | One set of rings feeds both |
| Element identity | 5 % | 5 | Every wall keeps its own geometry and selection |
| Performance | 5 % | 5 | Well under one frame |
| **Weighted** | | **4.65 / 5 = 93 %** | |

## v0.5 addendum: openings on any wall, tangent curves, rounded corners
- **Openings are hosted by distance along the wall** (`src/openings.js`): `s` (cells from the wall's start) and `width`. The cut is a band between two lines square to the wall at `s` and `s + width`; on a curve those lines are radial. Old doors (`at` on a square wall) are converted when read, with the same place, swing side and hinge (test W19).
- **Placement** works on the free stretches of the wall, face to face (the faces of walls that join it, widened for angled meetings), keeping 2 in (`JAMB`) from those faces and from other openings. It snaps to the middle of the stretch, else to 2 in steps measured from the face before it. Dimensions are to those faces.
- **Validity** keeps the old rule: an opening may run into a joined wall's thickness (the engine trims it at the face), but not across a tee'd wall's centreline.
- **Pinning**: before any wall edit, each opening's middle is noted; after it, the middle is found again on the changed wall (W20).
- **Tangents**: for a chord a→b, an arc leaving a in direction t has sagitta (c/2)·tan(α/2), α the angle from the chord to t (`tangentBulge`). Arc ends now carry a point 0.1 % from each end, so the engine reads the true tangent and joins tangent curves straight on (an I joint) rather than as a corner.
- **Round a corner** (`filletOps`): pull both ends back by T and join them with an arc of radius T·tan(θ/2), tangent to both (W22).
- **Room analysis** now separates two neighbouring cells when their centres lie on opposite sides of a wall facet (a centre on the line counts as the left side). The old method only blocked grid edges the line crossed, which let a curve that runs flat inside one row of cells leak (W17). Ends drawn to another wall's face are run on to its centreline for the analysis, as for the drawing.

## Known limits
- Windows in drawn walls are glass inside the unit: they let sight and sun through, but daylight depth still counts only the shell's windows, and the test shell's own windows stay fixed.
- Door leaves in curved walls are flat (as they are built); the swing is checked against furniture as the square the leaf sweeps.
- Room analysis is still a 6 in grid: an angled or curved wall is the set of cell boundaries it separates. The drawn wall is exact.
- Curve faces are straight facets of at most 4°, so "tangent" is exact in the model and smooth to within one facet (2°) in the outline.

## Files
| File | Shows |
|---|---|
| `before-plan.png`, `before-3d.jpg` | v0.3: notches, painted-over T and X, overlapping 3D boxes |
| `after-plan.png` | The same junctions in v0.4 |
| `after-tests-sheet.png` | Every test scene, drawn by the app's own renderer |
| `after-3d.png` | The editor in 3D: a curved wall, a 42 in wall, an 8 in wall, all joined |
| `after-openings-sheet.png` | v0.5: a room closed by a curve with a door in it, a tangent curve, a rounded corner |
