# Stroom: the geometry and BIM plan

Draft 2, 2026-12-22. **Step G1 is nearly done; the rest is not built yet.** The owner agreed to start with the first five steps.

This replaces the order in `docs/plan/geometry-roadmap.md`. The finished work listed there still counts.

## The goal

**Nobody ever hits a wall where Stroom says "you can't do that", and whatever they make is still building data.**

We don't get there by adding a tool each time a picture shows something new. We get there with a few general tools that
combine, and a way to give any shape a meaning: floor, wall, stair, railing, planter.

## What "parametric" means

**Parametric means the building remembers the recipe, not just the shape.**

Take a balcony. A plain 3D program stores its final surface. A parametric one stores "this floor's edge, 5 ft out from the
glass, 8 in thick". Move the glass and the balcony follows.

| Program | What it is best at | Where it hurts |
|---|---|---|
| **Revit, Archicad** | Every object knows what it is. Walls, floors and doors follow each other. Drawings and schedules come free | Unusual shapes. In Revit, slanted walls lose clean corners and doors in them leave gaps |
| **Rhino** | Any shape, from a small set of precise commands | The shape doesn't know it is a floor |
| **Grasshopper** | One rule drives many versions | A second program to learn, and one-off exceptions are awkward |
| **SketchUp** | Point, see the snap, drag, type the number | Simple shapes, little building data |

Stroom should feel like SketchUp, reach shapes like Rhino, vary like Grasshopper and remember like Revit.

## Where Stroom really stands

Tested or read in the code on 22 December 2026.

| Question | Honest answer |
|---|---|
| Do we have real doors? | **No.** A door is a hole in 3D: no leaf, frame or handle. Its height is fixed at 80 in. Only a door inside a glass opening gets a frame |
| Do we have real windows? | **Partly.** Any outline, glass depth, frame, posts and rails. No opening sashes, sill, trim or saved types |
| Can you draw a floor? | **No.** Floors are worked out from the walls. You can't pull a floor's edge |
| Can you draw a roof? | **No.** It is a flat lid on the top level |
| Beams, columns, materials, wall layers? | **None** as real objects |
| Can you extrude or cut any shape? | **Only on a wall.** Solids can't stand alone or follow a path |
| How do you pick your lot? | Click it on the map. The lots come from the **county**, because OpenStreetMap has no legal parcels. Works in Franklin and Hamilton (Ohio), Cook (Illinois) and Harris (Texas). Anywhere else you get a point and no lot line |
| Can you join two lots, or fix a wrong line? | **No** |
| What happens to a building already there? | Stroom assumes it will be replaced. It stays as a dashed outline and a ghost in 3D, and casts no shadow. **You are never asked.** You can't keep or renovate it |
| Is the ground sloped? | **No.** Always flat |

### Your tower, tried today

![The tower in Stroom today](plan/shots/tower-today.png)

*A labelled test made from the picture, not a real site. A script made these edits. Nobody drew this by hand.*

Stroom can already **hold** this building: 14 floors, each with its own curved edge, set-back glass, railings and trees. What
fails is **making** it.

| What the picture needs | Stroom today |
|---|---|
| Draw the wavy edge once and let it change up the tower | Every floor drawn alone: 2 curves of 16 points each, 14 times. **448 points** |
| Pull one balcony out on one floor | Move points by hand on that floor |
| A floor edge you can shape | Faked with a railing, because the floor follows it |
| Glass railings, soft slab edges, planters | Solid railing, square edge, no planter |
| Open it in 3D at once | Was **15 seconds**, now 1.6 (step G1) |

### A fault on the live site (fixed 22 December 2026)

The website's security setting blocked the engine that cuts solids, so IFC export failed on stroom.astudios.dev. It worked on
this Mac, so the tests never saw it. It is fixed and checked on the live site, and a test now runs under the live settings.

## The tools: nine verbs

These are all the shape tools there will be. Each works on anything: a floor, a wall, a roof, a window, a planter.

| Verb | In plain words | Today |
|---|---|---|
| **Draw** | A path of lines, arcs and smooth curves, open or closed, on any flat surface | Walls and wall openings only |
| **Shape** | Grab a face, edge or point and pull, split or round it, or type the number | Walls and openings only |
| **Offset** | The same line, a set distance in or out | Walls, and any shape or flat face (key O) |
| **Extrude** | Give an outline a thickness or height | On walls only |
| **Repeat** | Up the levels, along a line, round a point, mirrored. One original drives the copies | Whole levels, and openings in a row |
| **Vary** | Let any number behind a shape (size, wave, turn) change by level, along a line, or near something | **Missing. This is what makes your tower** |
| **Combine** | Join, cut, keep the overlap, split | Behind the scenes only |
| **Sweep** | Run a cross-section along a path | Missing |
| **Loft** | A smooth shape through several outlines | On walls only |

Two more turn a shape into a building:

- **Divide and fill:** split any surface into cells, put something in each cell and a bar on each line. This is curtain walls,
  windows, cladding, tiles, screens and louvres.
- **Name it:** say what any shape is. It keeps its shape and gains a type, materials and a line in the schedule.

### How they add up

| You want | Made from |
|---|---|
| Your tower | Draw glass → Offset for the floor edge → Repeat up → **Vary** → Offset and Sweep the railing |
| Arcade with flared arches | Draw arch → Loft to the wall face → Combine → Repeat |
| Moulding, sill, gutter, handrail, beam | Draw a cross-section → Sweep |
| Column with a wide head | Draw → Extrude or Loft → Name it |
| Twisting or tapering tower | Repeat → Vary the turn or the size |
| Gabled, hipped or folded roof | Draw → Extrude → Shape the ridge |
| Custom façade panel | Divide and fill, with your own component |

**The rule:** if a building needs a new button, first show why these can't make it. No arc tool, no wavy-tower tool.

### Shrinking 448 points

**Store the recipe, not the points.** The test tower's 448 points come from about a dozen numbers: two floor sizes that
alternate, how round the corners are, how many waves, how deep they are, how far the wave turns on each floor, and the glass
inside it. Change one number and all 14 floors change.

There were two ways to get there, and both were measured on the tower (22 December 2026):

| Way | What you give | How close it gets |
|---|---|---|
| Draw some floors, blend between them | 3 floors | misses by up to 29 in |
| | 5 floors | misses by up to 11 in |
| **Give the edge a wave, and turn it as it rises** | **about 12 numbers** | **exact, because that is how the test was made** |

Blending fails because it flattens a wave that turns. So Vary has to change the *numbers behind* a shape (its size, its wave,
its turn), and not only slide points between floors. Blending stays, for shapes that don't follow a rule.

The recipe always leaves room for the hand: pull one balcony on one floor and that floor keeps its difference.

**Speaking uses the same recipe.** "Make the waves deeper and turn them a little on every floor" sets two numbers. The mouse
drags the same two numbers. The engine still draws the building by rule, and speech only fills in the numbers.

**Instant is a requirement.** Something must move on screen within 0.1 seconds, by voice or by mouse. Slower work, such as
joining walls, finishes behind it. Every step is timed on the 14-storey tower.

## What makes the big programs dependable

These sit under every verb. They matter more than the number of tools.

1. **Types.** Change "Door type A" once and all 200 change. One door can still differ.
2. **Relationships.** A wall meets the slab above. A window belongs to its wall.
3. **Names that last.** Stroom remembers "the outer edge of the Level 8 floor", never "face 14". If that edge goes, Stroom
   asks. It never quietly picks another.
4. **Precise input.** Snap, live preview, and a typed number for every size.
5. **Failing honestly.** If a shape can't exist, Stroom shows where and why, and keeps the last good one.

**The engine:** keep Manifold, which is already in Stroom. On this Mac it joined a made-up 15-storey building of 600 straight
walls in about a quarter of a second. It works in small flat faces, so exact rounding of 3D edges and STEP files would need a
second engine (OpenCascade). We load that only when a real project needs it.

## The steps

One at a time. Each step ends with something you can open and use.

| # | Step | What you can do after it |
|---|---|---|
| G1 | Solid ground | Export IFC from the live site, and open a tower in 3D quickly |
| G2 | Real objects, starting with doors | Place a real door and change its type everywhere |
| G3 | Your lot, properly | Join lots, fix the line, keep or remove what is there |
| G4 | Draw and shape anything | Real floors and roofs you can pull |
| G5 | Repeat and vary | **Your tower, by hand, in minutes** |
| G6 | Cut and join anything | Any opening through any floor, wall or roof |
| G7 | Façades and windows | Curtain walls and windows you design yourself |
| G8 | Sweep and loft | Mouldings, rails, beams, slanted and tapering walls |
| G9 | Make your own component | Build a parametric part and share it |
| G10 | Drawings and exchange | Sections, tags, schedules, and files in and out |

### G1. Solid ground

- [x] IFC export and solid cutting work on the live site.
- [x] A Studio test runs under the live site's own settings (SP68), so this can't happen unseen again.
- [x] The 14-storey test tower opens in 3D in under 2 seconds (1.6), and an edit in plan takes under 0.1.
- [ ] The same tower **with 23 furnished apartments** does too. Today: 2.9 seconds to open, 0.22 for an edit with 3D open.
- [ ] Joining the floors never holds up the mouse. Today it stops the page for up to a second at a time, for about 6 seconds
      after a big building is opened. The joining has to move to a worker, beside the page and not in it.

### G2. Real objects, starting with doors

One common way to describe every object: what it is, its type, its materials, its level and what it is attached to. Doors come
first because they are the most visible gap. Floors, roofs, columns and beams become objects here too.

- [ ] A door has a leaf, frame, handle, threshold and trim, in plan, 3D and elevation, with any size.
- [ ] Single, double, sliding, pocket, folding and glazed doors are settings of one door, not six tools.
- [ ] Changing a type changes every door of that type. One door can differ, and says so.
- [ ] Walls have layers with materials, and the layers meet cleanly at corners.
- [ ] Every drawing saved before this opens unchanged.

**You decide:** which door types we draw first. Claude suggests a flat hotel door and a glazed entrance.

### G3. Your lot, properly

- [ ] Confirm the lot after a search. Click neighbouring lots to join them.
- [ ] Drag or type a corrected boundary. The county's line stays underneath, with one tap to go back.
- [ ] Where no lot data exists, draw the lot yourself. It is marked "drawn by you".
- [ ] Stroom asks about **each building on the lot: remove it or keep it?** Nothing is deleted. A removed building can come back.
- [ ] A kept building casts its shadow and can't be built through by accident.
- [ ] A building that crosses the lot line is shown, and you are asked. It is not cut automatically.
- [ ] Real ground heights from the US Geological Survey, and you choose where the ground floor sits.
- [ ] The screen says: county tax map line, not a survey.

**Renovate** comes after G6, because it means cutting an existing building.

### G4. Draw and shape anything

Draw, Shape, Offset and Extrude on any level, wall face or sloped plane.

- [ ] Draw a floor on its own, pull its edge, round a corner, cut a hole.
- [ ] A floor can still follow the walls if you want it to. You choose, and can see which it is.
- [ ] Make a gabled, a hipped and a single-slope roof with the same tools.
- [ ] An extruded shape can be named a planter, bench or column, and is counted as one.
- [ ] Every edge and point can be snapped to, typed and undone.

### G5. Repeat and vary

- [ ] Draw one floor, repeat it up the building, and shape a few key floors. The floors between blend.
- [ ] An edge can carry a wave or another repeating shape, with its size, count and turn as numbers.
- [ ] Any number can vary by level, along a line, or by distance to something. You see it as a curve you can pull.
- [ ] Pull one balcony on one floor. It stays when the rule changes later.
- [ ] If a balcony folds over itself, Stroom marks the spot.
- [ ] **Your tower is drawn with mouse and keyboard only, in under 15 minutes**, with floors that schedule and export as floors.

### G6. Cut and join anything

- [ ] Any solid can cut, join or split any other, and stays editable afterwards.
- [ ] One opening tool goes through a wall, floor or roof, at any slope.
- [ ] An existing building can be cut: keep half, remove half.

### G7. Façades and windows

- [ ] Divide any surface, flat or curved, evenly or by hand. Merge cells. Corners work.
- [ ] Fill each cell with glass, a panel, a door, an opening window or your own component.
- [ ] Bars have a cross-section you draw.
- [ ] A window has a frame, sash, sill, head, trim and depth in the wall, each editable down to the detail.
- [ ] Missing window parts, each a real part with its own sizes: lintel (height, how far it runs past the opening), outside sill (how far it
  sticks out, slope), inside sill, inside trim, the opening part (hinged, sliding, fixed), how the wall's finish turns into the opening.
- [ ] Surround: draw a profile, click the window's edge, it runs round any outline. It follows when the window is resized. (Owner, 22 December 2026.)
- [ ] Save a window as a type. Change the type and every window using it changes; one window can still differ.

### G8. Sweep and loft

- [ ] Run any drawn cross-section along any path, including one that climbs.
- [ ] Slanted and tapering walls still take doors and still meet at corners. This is where Revit struggles.
- [ ] Loft through any number of outlines, with control of which corners meet.

### G9. Make your own component

What Revit calls a family. You draw it with the same tools, on the same screen, and name the sizes that can change.

- [ ] Build a façade panel, a door and a chair, each with sizes that can change.
- [ ] A size can depend on another, such as "handle height = half the door".
- [ ] A bad size is refused, with the reason.

### G10. Drawings and exchange

- [ ] Plans, sections and elevations come from the model with tags, dimensions and schedules.
- [ ] The whole building goes to IFC in one file, and is checked in another program.
- [ ] Shapes from Rhino can come in and be given a meaning.

## How we stop the back and forth

You shouldn't have to find pictures to discover what's missing. We fix the exam now, and Claude runs it.

| # | Benchmark | What it proves | Passes after |
|---|---|---|---|
| 1 | A plain house with a gabled roof | The everyday things | G4 |
| 2 | Your wavy tower | Varying floors, balconies | G5 |
| 3 | SEDIMENT | A real hotel: atrium, arches, terraces | G7 |
| 4 | Farnsworth House | Thin steel, large glass, exact detail | G7 |
| 5 | Villa Savoye | Columns, ramp, ribbon windows, roof garden | G8 |
| 6 | A real house on a real Ohio lot, half kept | Renovation | G6 |
| 7 | A twisting tower | Turning by height | G5 |
| 8 | A slanted, folded façade | Slopes, corners, custom panels | G9 |
| 9 | Guggenheim New York | A spiral floor and a dome | G8 |

**The rules of the exam**

- Mouse and keyboard only. No scripts that skip the tools.
- The score is written down every time: what worked, what failed, how many clicks, how long.
- Real buildings are drawn from published drawings, with the source named. Numbers we don't have are marked.
- A failure is fixed in the general tool, then tried on **two other buildings**, so nothing is patched for one picture.
- Each tool is also tested with thousands of random edits. Volumes must add up and every solid must be closed.
- **The owner's part:** once a step passes, bring one surprise building we didn't plan for.

## After the ten steps

The owner wants all of these in the end (22 December 2026). They come after G10, because each one stands on the steps before it.

| Later | What it needs first |
|---|---|
| Pipes, ducts and wiring | Sweep (G8), your own components (G9), and clash checks |
| Steel connections and rebar | Real beams and columns (G2, G8), cutting (G6) |
| Smooth, car-body surfaces, and exact rounding of any 3D edge | A second geometry engine (OpenCascade), loaded only when used |

Matching everything in Revit and Rhino is a direction, not a date. Until then, a shape we can't make can come in from another
program (G10) and be given a meaning.

## Sources

Four research notes, with a link for each claim and a mark on what wasn't verified, are in
[`docs/research/notes`](research/notes): BIM programs, free modelling, browser geometry engines, and sites with existing
buildings. The comparison is from their help pages. Nobody ran Revit or Rhino for this.

## Owner's direction, 22 December 2026: roofs, windows, columns, details, ceilings, planting

**The test for every tool: is it 10 times easier than Revit or SketchUp?** One easy way to do a thing, never a second harder one beside it.
Nobody should have to learn "click this, then that" (SketchUp's Follow Me) or find the right view first.

**Roofs come first among building parts.** Most American houses have pitched roofs. They get a system of their own that is right every time.
- [ ] Hip, gable, shed, gambrel, mansard, dormers, valleys, and two roofs meeting cleanly.
- [ ] The wall rises to close a gable. The roof follows when the walls move.
- [ ] Real layers, eaves, fascia, soffit, gutters, ridge. Tested on real American house plans as well as random outlines.

**Windows** (sketch: `geometry/pictures/plan-windows.png`)
- [ ] Click a window and change it there: surround, lintel, sill, bars, how it opens, glass depth. Pick a profile or draw one, and it wraps by itself.
- [ ] Move bars by dragging, add one by double-clicking.
- [ ] A list of every window, by level and room. Tick the ones that get the design and watch them change. Click a name and the view flies to that window.

**Columns** (sketch: `geometry/pictures/plan-columns.png`)
- [ ] Square, round, steel, tapered, classical (base, shaft with flutes, capital), or any drawn profile. One, a row, or a grid.
- [ ] Finds the floor below and the underside above by itself; cut to a sloping roof. Holding weight or decoration.
- [ ] Columns that flow or branch out into the ceiling or roof.

**Details**
- [ ] Open a detail at any joint: window to wall, column to ground, wall to floor, roof to wall. It is cut from the real parts, not a separate drawing.
- [ ] Filter what shows: structure, waterproofing, insulation, trim, sizes. Click any piece to edit it.
- [ ] Bolts, plates, lintels and footings are marked "engineer to check" until someone qualified has.

**Ceilings and lighting**
- [ ] Dropped ceiling over a room, or over any outline inside it, at its own height, with trays, coffers, cornices and hidden light strips.
- [ ] Lights placed in it, alone or in rows, and counted.

**Planting**
- [ ] A tree is its species, its size now and full grown, root ball, planting soil, mulch ring, stake, and spacing. Grass is sod or seed over topsoil.
- [ ] The grass stops at the mulch by itself. A planting list and specification come out as a document.
- [ ] Stroom keeps its own library of real plants and products, looked after by its own people, each with its source.

**The profile and ornament library** (owner's idea, 22 December 2026)
- [ ] Ready-made profiles and carved parts: column tops and bases, cornices, window surrounds, skirting, handrails, roof edges. All modelled inside Stroom.
- [ ] Each is a recipe with a few sizes that change its look (leaf rows, curl, depth, number of grooves), by slider or by dragging the part. Never a frozen 3D object.
- [ ] One library feeds every tool. Your own drawn profile is saved into it, next to the ready-made ones.
