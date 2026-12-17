# Editor baseline: audit, root causes and plan

Audit of the Stroom planner (v0.6, 17 Dec 2026) against the professional baseline brief. It is written before the
work starts, then updated with the results (see RESULTS.md).

## What the reference tools teach (principles, not interfaces)

| Tool | Principle | What Stroom takes from it |
|---|---|---|
| SketchUp | Inference: point, line and shape inferences are found from the geometry under and around the cursor, and hovering a point tells the engine to favour aligning to it. Shift locks the current inference; arrows lock an axis. | One inference engine for every drawing and editing tool; hovering acquires a point; Shift locks the direction. |
| AutoCAD | Object snap tracking: hovered snap points are *acquired* (+) and dashed alignment paths run from them; polar angles; a temporary override turns snapping off. | Acquired points with horizontal / vertical / polar guides through them; the intersection of two guides is a snap; Alt turns all snapping off while held. |
| Revit | Temporary dimensions you click and type; hosted elements belong to their host and move, flip and regenerate with it; Tab cycles candidates under the cursor. | Type a number while drawing and press Enter; the openings stay hosted by distance along their wall; Tab cycles what is under the cursor. |
| Rhino | SmartTrack temporary reference lines and points; a selection menu when picks overlap; Alt temporarily toggles object snaps. | Guides drawn only while useful; overlapping picks are resolved by priority, then Tab. |
| Blender | Modal transforms: during a move you can type a value, constrain to an axis, Enter applies, Esc cancels and restores. | Every drag is modal: Esc cancels and puts it back; numbers typed during a drag apply. |

Sources: [SketchUp drawing basics and inferences](https://help.sketchup.com/en/article/3000083),
[SketchUp quick reference card](https://download.sketchup.com/QRC2026/HC-QRC2026-en-LO-windows.pdf),
[AutoCAD: tracking points using object snaps](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-LT/files/GUID-665DC37F-8C3E-414A-9369-72A13C0BE07A.htm),
[Revit: about temporary dimensions](https://help.autodesk.com/cloudhelp/2018/ENU/Revit-DocumentPresent/files/GUID-74FFB00B-FB29-44B7-8FEA-613DBE010AD4.htm),
[Rhino: SmartTrack](https://docs.mcneel.com/rhino/mac/help/en-us/options/modeling_aids_smarttrack.htm),
[Rhino: selection commands](https://docs.mcneel.com/rhino/9/help/en-us/commands/selection_commands.htm),
[Blender: numeric input](https://docs.blender.org/manual/en/latest/scene_layout/object/editing/transform/control/numeric_input.html).

## Capability audit (before)

| Area | Exists | Missing or broken |
|---|---|---|
| Snapping | Wall ends; nearest point on a wall with a perpendicular foot for straight walls; 15° angles; grid; Shift = free angle | Midpoints, intersections, arc centres, parallel, perpendicular to the start wall, alignment with earlier points, guides, equal length, numeric length, angle lock, a real override, closing a profile with alignment |
| Selection | One entity at a time (`ui.sel`); walls by thickness, furniture by footprint, openings near their wall line | Multiple, add/remove, window and crossing boxes, cycling, filters, connected, select all, groups, lock, hide; a door can't be picked by its leaf or swing |
| States | Implicit `drag.mode` strings | Dragging on empty floor *draws a wall* in select mode (I03 fails); Esc only cancels drawing, not a drag; no numeric state; shortcuts fire while a field is focused only partly guarded |
| Lifecycle | Create, select, move, rotate (furniture R), delete, undo, persist, regenerate | Duplicate (none), mirror (doors flip only), numeric position for furniture and openings, wall length and angle by number, size customisation for furniture, invalid-operation feedback is inconsistent |
| Openings | Hosted by distance along any wall (straight, angled, curved), drag along and across walls, flip, widths, sill and head, regenerate with the host | Numeric distance from a jamb, duplicate, mirror, a door picked by its swing |
| Walls | Joining (L, T, X at any angle and on curves), ends, slide, curve, round a corner, thickness, height | Split, trim / extend, parallel offset, face alignment when the thickness changes, numeric length and angle |
| Glazing | Windows in walls | Glass partitions, frameless glass, shower enclosures, glass doors, curtain walls with mullions and transoms |
| Furniture | Catalogue pieces with true sizes, clearances, R to rotate, arrow nudge | Mirror, duplicate, numeric position, size override, wall alignment |
| Tests | Geometry and analysis tests in pages | No tests that move a real pointer, press real keys or check selection states |

## Root causes

1. **No shared inference engine.** `snapPoint` is one function with three fixed tiers (end, on-wall, angle/grid). It
   cannot rank candidates, remember points or combine two inferences (a direction and an alignment), so a rectangle
   of separate walls can only close by eye or by the grid.
2. **Selection is a single id.** Every panel, drag and key handler reads `ui.sel` as one entity, so multiple
   selection, boxes, groups and batch operations had nowhere to live.
3. **Hit-testing is per entity kind and only on the host line.** Openings are found by their distance to the wall
   path, so the visible leaf and swing don't count; there is no ranking or cycling across kinds.
4. **The pointer is one long `if` chain.** States are implied by `drag.mode`; the select tool's fallback for empty
   floor was "swipe to draw a wall", which is why I03 fails and why a mis-click creates geometry.
5. **Lifecycle operations were added per feature.** Delete and rotate exist because they were asked for; duplicate,
   mirror and numeric positioning were never asked for, so they don't exist. There is no checklist an entity has to
   meet.
6. **Wall types are implicit.** A wall is always opaque poché, so glazing could only be a window inside a wall.
7. **Tests check geometry, not interaction.** Nothing moves a pointer, so interaction regressions are found by the
   owner.

## Architecture (after)

- `src/infer.js`: the inference engine. One call, `infer(ctx, p)`, ranks every candidate (points, guides,
  directions, walls, grid) by screen distance and a fixed priority, and returns the point, its kind, a label and the
  guides to draw. It remembers acquired points through a drawing operation. Screen tolerances (px) are separate from
  geometric tolerances (cells). Used by the wall and arc tools, wall-end editing and opening placement.
- `src/units.js`: parsing typed lengths and angles (`12'6"`, `12.5`, `150in`, `3.2m`, `300mm`, `12'<45`).
- `src/select.js`: hit-testing and selection. Every entity kind gives its pickable shapes (a door: opening, leaf,
  swing arc); picks are ranked (handles, openings, furniture, walls) then by distance; Tab cycles. Box selection with
  window (left to right) and crossing (right to left). Filters, connected walls, groups, lock and hide.
- `src/edit.js`: entity operations as plain functions that return ops: duplicate, mirror, rotate, move by a vector,
  split, extend, offset, align a face. Every entity kind lists which operations apply, and the ones that don't say
  why (the lifecycle table in this file is generated from it).
- `src/app.js`: the pointer is an explicit state machine (`idle`, `hover`, `boxSelect`, `drawing`, `chain`,
  `dragging` with a sub-kind, `pan`, `numeric`). Esc always cancels the uncommitted operation and restores the model;
  Enter applies typed numbers; keys are ignored while typing in a field.
- Walls get a `kind`: `wall` (default), `glass` (a frameless or framed glass partition) or `curtain` (mullions and
  transoms). Glass lets sight and sun through, still bounds rooms, and draws as glazing in plan and 3D.
- Tests: `tests/e2e/` drives the real app in Chrome with Python Playwright: pointer moves, clicks, drags, keys, typed
  numbers, and touch. Geometry stays in the test pages.
- Dependencies: none added to the app. Clipper2 (already in) does the geometry. Playwright is a development tool
  only. RBush, XState, Graphology and the rest were considered and not needed at this size: a few hundred entities
  are hit-tested faster with a bounding-box prefilter than the index costs to maintain, and the state machine is a
  dozen states.

## Plan, in order

1. Browser interaction test harness (so every later step is checked by real input).
2. Inference engine and numeric input (S01 to S05, I08).
3. Selection and states (I01 to I07).
4. Entity operations: duplicate, mirror, numeric position and size, walls split / extend / offset / face (F01 to F03, O01 to O05).
5. Glazing: glass partitions, glass doors, curtain walls (G03, G04).
6. Persistence, 2D/3D sync, viewport and touch (R01 to R05).
7. Explore as a new student, record and fix defects, score the rubric.
