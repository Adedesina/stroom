# Roofs: one system for every pitched roof

The contract for the roof system (designed 22 December 2026; **steps 1 to 4 of 8 are built**, the rest is not). It extends `docs/geometry/SHAPES.md`; the HARD RULE in `CLAUDE.md` stands above both.

The picture: `plan-roofs.png` (sketch).

**The promise.** Click Roof, click once more, and every wing of the house has a roof that sits on its walls and meets the others. After that a person changes *sides*, never picks a roof type.
Gable, hip, shed, saltbox, gambrel, mansard, Dutch gable and clipped gable are results of side settings. None of them is a button, a template or a word in the code.

Marks used here: **tried** = run in a throwaway copy of the kernel on 22 December (see "What was tried"). **read** = taken from the code. **to verify** = a code or trade value not yet checked against the text that applies.

---

## 1. The model

Three ideas carry everything.

1. **A side has a profile**, not one pitch: a list of heights and pitches, going up.
2. **Roofs meet by rule.** All sloped roofs of the building are solved together. Nobody joins two roofs.
3. **Edges know what they are** (eave, rake, ridge, hip, valley, wall joint, pitch break). Fascia, soffit, gutter, flashing and lengths come from that.

### 1.1 The data

A roof stays what it is today: a shape with `make: 'extrude'`, `as: 'roof'` and a `slope`. Only `slope` grows. Lengths in inches, pitch = rise in 12, `null` = upright.

    slope = {
      pitch, over, thick, on,          // as today
      by: { [edge]: pitch | null | side },
      rake?,                           // overhang past upright sides. Absent = over
      ceil?: true,                     // a flat ceiling under it (section 4). Absent = open, as today
      layers?: [{ name, mat, t, src }],// from the inside out, t square to the slope. Replaces thick when present
      trim?: { fascia?: { d, t, mat }, soffit?: { kind: 'level' | 'slope', t, mat }, gutter?: { w, d, mat } }
    }
    side = {
      p?: pitch | null | [[z, pitch | null], ...],   // the profile. z = height above the plate (at.o z); the first entry is where the side starts
      over?,                                         // its own overhang. Absent = worked out so that the fascia stays level (1.3)
      meets?: true                                   // this side runs into another roof or a wall: no overhang, and carried on until it is hidden
    }

- `edge` is the edge number of the outline, as today. An edge of an inner court is `'1:3'` (hole 1, edge 3); today only the outer outline can have settings (read, `solids.js` slope()).
- **A roof over a wing, a cross gable, a porch roof and a dormer are the same thing**: another roof shape with a `meets` side. No dormer element, no "roof group" to manage.

Two small additions outside the shape:

- `wall.stands = <roof id>`: a real wall that stands on a roof (dormer front and cheeks). Its foot is found from that roof and its top from the roof above it. It makes no room and is not in the plan's flood fill.
- `room.said.vault = true`: this room is open to the roof. Without it, a room under a roof with `slope.ceil` has a flat ceiling (section 4).

### 1.2 Every type, as side settings

Rectangle, long sides A and C, ends B and D. `6` is an example pitch.

| Result | A, C | B, D | Tried |
|---|---|---|---|
| Hip, pyramid | 6 | 6 | works today |
| Gable | 6 | null | works today |
| Shed | A 6, C null | null | works today |
| Saltbox | A `[[0,6]]`, C `[[-36,6]]` (starts 3 ft lower) | null | yes |
| Gambrel | `[[0,20],[72,6]]` | null | yes |
| Mansard with a near-flat top | `[[0,24],[96,0.25]]` | same | yes |
| Dutch gable | 6 | `[[0,6],[48,null]]` | yes |
| Clipped gable (jerkinhead) | 6 | `[[0,null],[48,6]]` | yes |
| Flared eave, flatter over a porch | `[[0,3],[24,9]]` | any | same mechanism |
| Cross gable, wing, dormer | a second roof with a `meets` side | | yes |

An entirely level top is not offered as a pitched-roof side: 1/4 in 12 is the lowest slope read for membranes and standing seam (R905, to verify). A flat roof stays the level's own roof slab.

### 1.3 Where the eaves go

Before step 2 every eave was lowered by the MAIN pitch, so a side with its own pitch missed its wall (the audit measured 12 in too high and 6 in too low). The rule, built:

- **The slope always passes over its own wall at the plate.** Walls are never changed to suit a roof.
- **The fascia stays level.** Drop of the eave = `over * pitch / 12`. A side with pitch `q` gets overhang `over * pitch / q`. With 12 in eaves at 6 in 12, a 12 in 12 side reaches 6 in, and a 4 in 12 side reaches 18 in.
- **Give a side its own overhang, and only that eave steps.** The card says it: "This eave now sits 3 in lower than the others."
- A lower or higher plate is a different start height; its eave drops from there.

### 1.4 How roofs meet

Built in step 4 (`src/roofs.js`). For each roof `i` two closed solids:

- `sheet_i`: the roof itself, with eaves and rakes.
- `room_i`: all that is under its slopes **inside its outline**, and the house below that, down to the floor if it rests on walls.

        roof_i = sheet_i - the rooms of the others - the sheets of those that come before it

That makes the valleys, trims the hidden part of the lower roof, opens the main roof where another comes out of it, and stops a low wing at the house wall. Every roof stays a solid of its own, with its own number, card and IFC part.
Corrected in step 4: the first draft took the eaves into the cutting solid. A low wing runs on **under** the eaves of the house to the wall; with the eaves in, it was cut short and left a hole. Only at an inside corner where the eaves of two roofs are at one height is the eave cut too, and there the one below ends at the other.
Who comes first where two sheets are in one place: the higher one, then the one that does not run into the other, then the larger.

**Through a `meets` side** the roof is carried on until its end is hidden: from each corner of its end profile, follow the roof's own direction to the first hit on the other roof or wall; take the farthest, plus 1 in. If one never hits, or would stand free over the other roof, the roof ends there over the wall with its overhang, the wall of the higher part rises to it so that nothing is open, and the reason is given (section 6).
Never use "as far as possible": a dormer carried past the main ridge would cut a hole in the back slope.

**Which walls belong to which roof** (one press covers a house with several heights):

1. Take the enclosed parts of each level that no higher floor covers.
2. Rooms whose outer walls are all of one height, and lower than their neighbours', become a roof of their own **if they look out at least two ways** (corrected in step 4: rooms in the row that look out one way are the low side of a saltbox, rule 3). The rest of the outline stays one roof, on its highest walls.
3. Within one roof, a lower outer wall starts its side lower (saltbox). It is not a second roof.
4. A side lying on the walls of another part, or on a wall of the storey above, gets `meets`.

Wings of equal height in an L, T or U stay **one** outline. Its valleys come from the kernel, as today. A gable over a part of a straight wall is in one outline too (built in step 3: a corner is put in the side, and the gable's own two slopes are made there). Use a second roof only for different heights. Do not try to carry lower wings inside one outline: with eaves, the wing would stop at the main eave line and not at the wall.

### 1.5 Old files

- `slope.js`, `follow.js`, `carve.js` and `solids.js` are not on `main` (checked), so no published file holds a sloped roof. Only test files on this branch do.
- They open without conversion. A number or `null` in `by` reads as before; `thick` without `layers` stays one sheet, measured straight up.
- A roof with one pitch must come out the same as before, point for point (test SH70).
- Two things change on purpose, because they were wrong: a side with its own pitch now sits on its wall, and two crossing roofs now meet. Say so in `CHANGELOG.md`.
- What is worked out from walls (outline, `on`, `meets`, start heights) is written into the step, as `follow.js` does now. A saved drawing plays back without running the rule again.

---

## 2. The hand

A **Roof** button in the dock, key **J** (free today; B is set aside for Floors). "Over the walls" and roof making move here from Shape, so there is one way to make a roof. Shape keeps Slope for things that are not roofs, such as a heap of ground.

**One rule for all changes:** sides that have the same setting change together. Click one side first and only that side changes. Every number shown can be typed.

| To get | The hand | Count |
|---|---|---|
| A roof over the whole house, all wings and heights | Click **Roof**: it shows as a ghost, already meeting. Click the drawing, or Enter | 2 clicks |
| Gables at every end | Word in the tray, **Ends: Slope / Gable**. It writes the end sides (which sides are ends: step 3 below) | 1 click |
| One gable, or back to a slope | Click that side: it is picked. Click it again and it stands up, or slopes again | 2 clicks |
| Another pitch | Pull the ridge, or type `8` | 1 drag |
| Deeper eaves | Pull an eave outward | 1 drag |
| Roof running on over a porch | Click that side, pull its eave out | 1 click, 1 drag |
| Gambrel or mansard | Pull the small bar in the middle of a slope outward. The ridge stays; the matching sides follow | 1 drag |
| Dutch gable | Pull the bar on the hip end, click its upper part | 1 drag, 1 click |
| Clipped gable | Pull the bar on the gable end, click its upper part | 1 drag, 1 click |
| Saltbox | Lower the back wall, or pull the back eave down and out along its slope | 1 drag |
| Shed | Ends: Gable, then click one long side twice | 3 clicks |
| Dormer | Drag sideways across a slope. Its front, cheeks, roof and the hole appear. Then put a real window in the front | 1 drag, plus the window |
| Hipped or shed dormer | Click its front; for a shed also its two cheek sides | 1 or 3 clicks |
| Gable over part of a straight wall, wall dormer | The same drag, begun on the eave | 1 drag |
| Porch roof of its own | Drag a rectangle beside the wall. The side on the wall meets it. Type the height | 1 drag |
| Move a dormer or porch | Drag it. The meeting is solved while it moves | 1 drag |

- **Pointer.** A side lights up with its pitch. Three handles show, no more: ridge, eave, bar. A click is under 4 px of travel. A drag that starts on a handle does what the handle says; a drag across a bare slope makes a dormer. The first time, one line under the pointer says "Drag across: dormer".
- **The bar** moves in the upright plane square to its side. Its place gives both numbers at once: lower pitch = height / distance in, upper pitch = from there to the old ridge.
- **Plan and 3D both.** In the plan the roof's lines show while the tool is on, so sides, eaves and dormer widths can all be pulled there. The bar in the plan sets the distance in; the height is typed or pulled in 3D.
- Esc steps back once. Everything is one undo step. The existing arrows, chip, knobs and card are reused (`shapetool.js`, `numbersOf`).
- Nothing is refused silently: while a drag cannot be made, the last good roof stays and the reason stands by the pointer.

**Why this can be 10 times easier than Revit.** Revit's own help has the user sketch a second roof apart, go to 3D, turn the view, pick an edge and pick a target to join it
([Join Roofs](https://help.autodesk.com/cloudhelp/2020/ENU/Revit-Model/files/GUID-C1B7C157-5E55-4AF3-BBA7-B6FF8EBA7AF0.htm)), cut dormers with a further tool
([Dormer Opening](https://help.autodesk.com/cloudhelp/2020/ENU/Revit-Model/files/GUID-E715D7B4-5C53-4DD9-8F03-FB35981A797E.htm)), and pick fascia edge by edge
([Fascia](https://help.autodesk.com/cloudhelp/2014/ENU/Revit/files/GUID-AC61490D-F98E-481F-8779-FC14AF912E95.htm)). Here those three jobs do not exist. This is a **target from reading help pages**. Nobody has timed Revit. Step 8 writes down Stroom's own clicks and time per house.

---

## 3. Real parts

### 3.1 Layers
- Each layer's upper face is the same roof with every plane raised by `t * sqrt(1 + (p/12)^2)`, which is another set of start heights. The layer is the solid between two faces, so hips and valleys stay closed even with different pitches.
- Starting build-up for a new roof, all **recalled, to verify**: framing 5 1/2 in, sheathing 7/16 in, underlayment (drawn as a line, counted as an area), asphalt shingles 1/4 in. Shown on the card as "Not checked" until a source is attached.
- The framing layer is a depth, with "Framing: engineer or truss maker to check". Single rafters and trusses are not drawn in this round, and the drawing must not suggest them.

### 3.2 Edges

| Edge | Found from | Parts |
|---|---|---|
| Eave | a level rim | fascia, soffit, gutter, drip edge (length) |
| Rake | a sloping rim | rake board, soffit along the slope, drip edge (length) |
| Ridge | level, folds outward | cap (length) |
| Hip | sloping, folds outward | cap (length) |
| Valley | folds inward | lining (length, width when set) |
| Wall joint | roof face against a wall | flashing (length) |
| Pitch break | same side, two pitches | flashing (length) |

- Fascia, soffit and gutter are solids. **Mitres come by themselves**: fascia = the roof body with its outline moved out by the board's thickness, less the roof body, kept between the roof's top face and that face lowered by the board's depth. This also works along rakes and where a fascia steps. A gutter is a sweep along each eave run, closed at its ends.
- Caps, drip edge and flashing are lengths with a name, **not solids**, in this round. The card and the schedule say "counted, not drawn".
- Starting trim, recalled, to verify: fascia 3/4 x 7 1/4 in, soffit 1/2 in, gutter 5 in wide.

### 3.3 Walls under roofs
- One rule replaced `headsOf` (built, `fitOf` in `carve.js`): **a wall under a roof is fitted to the roof's underside.** An outer wall rises or is trimmed. An inner wall is only trimmed, or rises too if a room beside it is `vault`.
- Fit the top first, then cut doors and windows from the whole wall. A window in a gable then has glass and frame to its real head.
- A hidden roof still holds its walls' shape in the model, and the drawing hides both the roof and the added wall.
- Slabs: a storey's flat roof slab leaves out all that a sloped roof covers, on **every** level. Built 22 December 2026 (`roofedOver` in `follow.js`, `coverOf` in `app.js`; SH82o). It uses the roof's true outline, so the slab stays in the notch of an L. A roof drawn free counts if it starts within 6 in of the top of the walls.

---

## 4. In the drawings

- **3D, section, elevation, picture:** one solved mesh for all, from `roofs.js`. Layers and trim are cut in the section with a line between them.
- **Floor plan:** the roof outline stays dashed. New: under a low roof, a dashed line where the clear height falls under a height the person can set (starts at 60 in, recalled, to verify). A dormer's walls show in the plan of the level they light.
- **Roof plan:** a choice beside Plan. Eaves, ridges, hips, valleys, walls below dashed, an arrow down each slope with its pitch, chimneys and roof windows. Drawn from the edge list, not by hand.
- **Ceiling:** a new roof gets `ceil: true`: top rooms keep a flat ceiling at the plate, 1/2 in board (recalled, to verify), with the attic above. Click a room, **Open to the roof**, for a vault. Older roofs have no `ceil` and stay open.
- **One height question.** `underAt(x, y)` = height of the roof's underside, or null. Room area by clear height, headroom on stairs, sun and daylight all ask this one function.

### IFC (IFC4, as the exporter writes now)
- `IfcRoof` for each set of roofs that touch, with no shape of its own; its parts hang on it by `IfcRelAggregates`: one `IfcSlab` ROOF per slope. The IFC4 text says an assembled roof carries no body itself, and names dormers as roofs inside the roof
  ([IfcRoof](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcsharedbldgelements/lexical/ifcroof.htm)). So a dormer is an `IfcRoof` within the main one.
- `Qto_RoofBaseQuantities`: GrossArea, NetArea, ProjectedArea ([page](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifcsharedbldgelements/qset/qto_roofbasequantities.htm)). Each slab: pitch, sloped area, volume, layers as an `IfcMaterialLayerSet`.
- Gutter: `IfcPipeSegment` GUTTER ([page](https://standards.buildingsmart.org/IFC/RELEASE/IFC4/ADD2_TC1/HTML/schema/ifchvacdomain/lexical/ifcpipesegmenttypeenum.htm)). Fascia: `IfcMember`. Soffit: `IfcCovering` CEILING. Both choices to verify in another program.
- Dormer walls are `IfcWall`, their windows `IfcWindow`, the well an `IfcOpeningElement` in the main slab.

---

## 5. Quantities

Per roof and in total, in a **Roofs** list and in IFC: area of each slope (plan area x `sqrt(1 + (p/12)^2)`), plan area, volume per layer, and the length of every edge kind. Click a line and the view flies to it.
Hidden parts are never counted, because they are gone from the solid. Shingles in squares (100 sq ft) are shown without a waste factor, and the list says so.

---

## 6. Checks

**Geometry: always on.** Red = not made, the last good roof stays. Amber = made, worth a look.

| When | Words |
|---|---|
| A roof stands higher than the one it runs into | "This roof stands higher than the one it runs into, so it ends in a wall there. Make it lower or narrower and it runs in." Built in step 4; it is made, and the words stand in the tray. For a dormer (step 6): "Its ridge would stand higher than the main roof. Make it lower or narrower." |
| Shed dormer as steep as its slope or steeper | "It is as steep as the roof behind it, so they never meet. Make it flatter than 8 in 12." |
| Eaves meet across a court | "The eaves run into each other. Make them shorter." (today's words) |
| All sides upright | "At least one side has to lean in." (today's words) |
| Two pitches in one straight side | "One straight side can hold one slope. Drag across it to add a gable there." |
| The kernel cannot close it | Its own reason, and which sides |
| Valley or slope ends against a wall (amber) | "Water runs against the wall or the roof beside this one: a side of it slopes down that way. Click that side and make it upright." Built in step 4 for a side of the roof in hand that was set to slope towards what it lies on; in the tray, in plain ink, not amber yet. A valley that ends at a wall is not looked for |
| Level fascia makes a long eave (amber, over twice the main one) | "This eave reaches 36 in to stay level. Type a shorter one and it will step." |
| A roof side or gable setting lost because the walls changed (amber) | "One side had its own pitch and no longer exists." Built in step 2, for any setting: "One side of the roof had a setting of its own and no longer exists." |
| Low eave over a window or door (amber) | "The roof covers the top 7 in of this window." |

**Code advice: off until asked for, never blocks, own count** (the rule of 19 December). Each with section and status in `src/rules.js`:

- Covering against pitch, naming those that do fit: asphalt shingles 2 in 12, double underlayment under 4 in 12, metal shingles 3, slate 4, standing seam 1/4 (R905).
- Attic vent area (R806.2), attic hatch (R807.1), ice barrier reach (R905.1.2), cricket behind a chimney over 30 in (R903.2.2).
- Status for all: **"read in the 2025 California Residential Code through a page summary, to verify against the text that applies"**. None may be marked checked. The Ohio residential text has not been read.

---

## 7. What was tried

In a copy of `src/` outside the repo, on 22 December, in headless Chrome:

- **Profiles with pitch breaks** (about 15 places changed in `slope.js`): gambrel, mansard, Dutch gable, clipped gable, saltbox, and a gambrel on an L came out with the right faces.
- **Random outlines, 500 of each**, coverage checked: breaks at one height 494 good; breaks at different heights with some gables 481, of which 10 rightly refused (no slope reaches); irregular outlines 497; sides starting at different heights 500. The rest (18 of 2,000) were **refused** with "a side does not come out flat". None that passed the check was wrong, but the refusals are a gap to close. (Closed in step 2, which also found that the check of this trial was too loose: see there.)
- **The meeting rule**, six cases: house 9 as two overlapping gables, the same with a wing that runs in, a low wing against a gable wall, a low wing through an eave, a gabled dormer and a shed dormer. All closed, 1 to 6 ms each. On a grid of points there was one sheet over every room; two only where an eave really hangs over a lower roof. Behind the dormers the main roof was open, and the far slope untouched.
- **Not tried:** inner courts with profiles, automatic run-in length, automatic splitting by height, layers, trim, speed on a large house, more than two roofs meeting at one point.

How the break works, for whoever builds it: in `follow()`, the next pitch change of any live side is one more event. At height `t`, put a node at every corner of that side, give the line between them to both the old and the new part, and go on with a new edge record `{ same d and n, w: new speed, c: c + (w_old - w_new) * t }`. Keep one `c` for the nudged speed and one for the true speed: `sides()` must use the true one. Faces report the original side and the step, and **each step needs a surface number of its own**: with one number for the whole side, the drawing leaves out the line where the pitch breaks (seen in the trial).


---

## 8. Build steps

One at a time. Each ends with its tests green, the older SH tests green, and a picture for the owner. Tests act by real pointer and keys; `__rg` only reads results. Line numbers are of 22 December.

**Fixtures.** `tests/studio/houses.json`: outline, printed sizes, roof words, source link, and for each number `printed`, `scaled` or `estimated`. A pitch that no source gives is `"pitchFrom": "test choice"`. The walls are drawn by pointer with typed lengths. Houses are named H1 to H26 below, after the study's list:

| | House | Source |
|---|---|---|
| H1 | Ohler Farmstead, PA, L with gables (pitch about 9 in 12, scaled) | [HABS PA-6748, sheet 3](https://commons.wikimedia.org/wiki/File:House-_West_and_South_Elevations,_Second_Floor_Plan,_Roof_Plan,_and_Section_-_Ohler_Farmstead,_1375_Mill_Run_Road,_Mill_Run,_Fayette_County,_PA_HABS_PA-6748_(sheet_3_of_6).tif) |
| H2 | Bridge Tender's House, WY, saltbox and shed (about 7 and 2.6 in 12, scaled) | [HABS WYO,4-FOFEST,1D](https://commons.wikimedia.org/wiki/File:West_Elevation_and_Section_-_Fort_Fred_Steele,_Bridge_Tenders_House,_Fort_Steele,_Carbon_County,_WY_HABS_WYO,4-FOFEST,1D-_(sheet_3_of_3).tif) |
| H3 | Garden Valley bungalow, ID, nested gables (about 8 in 12, scaled) | [HABS ID,8-GARVA,2A](https://commons.wikimedia.org/wiki/File:Garden_Valley_Work_Station,_Large_Bungalow,_Garden_Valley,_Boise_County,_ID_HABS_ID,8-GARVA,2A-_(sheet_1_of_1).png) |
| H5 | Gordon-Van Tine 562, hip with dormer | [1921, p. 52](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n57/mode/1up) |
| H8 | Gordon-Van Tine 709, T | [p. 98](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n107/mode/1up) |
| H9 | Gordon-Van Tine 710, unequal wings | [p. 95](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n104/mode/1up) |
| H12 | Gordon-Van Tine 587, clipped gables | [p. 51](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n56/mode/1up) |
| H13 | Gordon-Van Tine 542, slope over the porch, shed dormer | [p. 101](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n110/mode/1up) |
| H15 | Gordon-Van Tine 704, gambrel | [p. 32](https://archive.org/details/GordonVanTineCoGordonvantinehomes19210001/page/n37/mode/1up) |
| H18 | USDA 6534, Cape, gabled dormers, lower wing | [1935, p. 46](https://archive.org/details/CAT85826150/page/n48/mode/1up) |
| H22 | USDA 7076, L hip, Dutch gable (outline fully printed) | [1951](https://archive.org/details/farmhousesfornor311unit/page/n5/mode/1up) |
| H24 | USDA 7046, two equal wings | [1956](https://archive.org/details/farmhousesforsou724unit/page/n23/mode/1up) |
| H26 | USDA 7096, split level | [1956](https://archive.org/details/farmhousesforsou724unit/page/n20/mode/1up) |

Every roof test also checks: solid closed; one sheet over every room; slope areas add up to the outline; every edge has exactly one kind; each slope passes over its wall at the plate within 1/16 in.

### Step 1. Walls and roofs agree · built 22 December 2026
`carve.js` (`fitOf`, `cutLevel`, `piecesOf`, `roomOver`, `roofOnWall`), `prisms.js`, `built.js`, `view3d.js`, `elevation.js`, `app.js` (`headMost`), `ifc.js`. `headsOf` is gone.
- **SH70** An older file with roofs opens; one-pitch roofs have the same points as before.
- **SH71** An inner wall ends at the roof's underside. A window with its head at 140 in in a gable has glass to 140 in, in 3D, square on and in IFC.
- **SH72** Hiding a roof hides the wall it added.

How it came out, and what the contract had not said:
- **Which walls.** The walls a roof rests on (`on`) rise to its underside. Any other wall is only cut where it would stand through. A wall outside the outline but under the eaves is cut only if it is no higher than the walls the roof rests on; a higher one belongs to another part of the house, and the roof meets it in step 4. Of walls with different typed heights, a lower one keeps its height.
- **Two roofs over one wall:** the higher underside counts, until step 4.
- **A roof that let go of its walls** neither raises nor cuts them, as before.
- **Order.** `builtLevel` and `piecesOf` fit the wall first, then openings are cut from the whole of it. `cutLevel(state, geo, clear)` leaves out what a hidden roof adds; with `{ all: true }` it is in, and that is what IFC and the limits on an opening's head use. Any new drawing has to pass `K.fit` on, or it shows unfitted walls.
- **A glass wall under a gable goes up as glass**, not as solid wall above glass.
- **An opening may go as high as the roof over it** (`roomOver`). Pulling its head stops there. One that already stands through the roof is marked red square on, cut off at the roof in 3D and IFC, and IFC names one that is wholly above it.
- **IFC:** each wall that a roof changed has `HighestPoint` beside its typed height, and is listed as "wall fitted to the roof over it".
- **Left for later:** the amber words "The roof covers the top 7 in of this window" (section 6), a room open to the roof (step 5), the plan where a cut wall ends below 4 ft (step 8), the slab rule of 3.3 on every level.

### Step 2. Sides with a profile, and eaves that fit · built 22 December 2026
`slope.js` (`slopes`, `follow`, `sides`, `sloped`, `outward` with a distance per side), `solids.js` `slope()`, `shapes.js` `shapeSay`, `follow.js` `fitted` (carry sides over; say when one is lost). "Do not rewrite" still holds: grow it.
Turn `tests/bench/slopes.js` into a test that **fails** below its limit, add profiles and courts, and put it in `tests-shapes.html`. Limits: no wrong roof ever; at most 0.5% refused.
- **SH73** Each row of table 1.2 by hand; faces and pitches as listed.
- **SH74** Sides at 12 and 3 in 12 with a 6 in 12 roof: each on its wall, fascia level; own overhang makes only that eave step.
- **SH75** H12 clipped front gable (its small side porch and pergola left out), H15 gambrel without its dormers, H22 with its Dutch gable.

How it came out, and what the contract had not said or had wrong:
- **Refusals.** 100,000 random outlines in 25 kinds, courts and mixed sides included (`run(4000, 777)`): 99,001 right, 985 where no slope reaches a part (rightly refused), **14 refused though a roof was possible (0.014%), none wrong**. The 18 of the trial were tiny faces, thrown out by a test made for whole outlines. The trial also let through faces up to 0.06 in outside the height where their pitch changes; those are now checked and come out right. `tests-shapes.html` runs 300 of each kind (K22) and fails over 0.5% refused or at one wrong roof; `?slopes=4000&seed=777` runs the long one.
- **A side that stands up where no wall is under it.** The contract did not have this. It happens at a Dutch gable, and wherever a gable's plane runs on over a lower wing (H12: over the front room). It was a hole. It is now closed by a panel as thick as the roof, fitted under the slopes beside it, or 1/4 in thick where two such planes meet in a corner. It begins in line with the wall next to it. SH73 to SH75 send lines out from inside the rooms: none may get out.
- **Eaves of a side that stands up first** (clipped gable): its overhang is `rake`, and the eave drops from the height where the slope starts. `[[0,null],[48,6]]` and `[[48,6]]` are the same roof.
- **A shed** with 12 in past its high wall goes on rising over that overhang: the underside is 153 in up over a 294 in span, not 147.
- **Sides are known by `'ring:edge'`** in courts, everywhere: picking, tray, pulls, following.
- **A side keeps its setting by being the same side**: old and new sides are paired by direction and nearness, all of them, not only those with a setting. Before, a setting could jump to another side that looked the same way.
- **Jogs under an inch** in the outline of the walls (a thin wall that goes on from a thick one) are no side of their own: the eave runs straight on along the outer wall.
- **By hand already:** click a side, then the tray has slopes or upright, its pitch, its eaves, the height it starts at, the height it changes at, and slopes or upright above that. In 3D a pull on the upper part of a side changes the upper pitch. More than two pitches in a side are kept and drawn, but the tray sets only the lowest two. The handles for all this are step 3.
- **Left for later:** a wall edit is still refused if the roof over it cannot be made with it ("The eaves run into each other: make them shorter"), as in step 1. Two different pitches in one straight side are refused with "One straight side can hold one slope: put a corner in it to give a part of it another"; the drag that makes a gable there is step 3 and 4.

### Step 3. The Roof tool · built 22 December 2026
New `src/rooftool.js` and `src/studio/rooftray.js`, on top of `shapetool.js` (`numbersOf`, arrow, chip, snapping); `studio.js` (dock, key J), `find.js`, `icons.js` (the roof icon exists), `card.js`. Move `#shWalls` and update SH15, SH43, SH50, SH68, SH69 to the new place.
- **SH76** H24: Roof, click, Ends Gable: three clicks, two valleys, ridges level with each other.
- **SH77** Pull ridge, eave and bar in 3D and in the plan; type each; Esc and undo. Same-setting sides move together, a picked side alone.
- **SH78** H1 main house: two valleys meet the ridge within 1 in, ridge about 7.7 ft above the eave (scaled source, so within 3 in).

How it came out, and what the contract had not said or had wrong:
- **Where it is.** `src/rooftool.js`: a pure half (`endsOf`, `endsSet`, `endsNow`, `partSet`, `partMoved`, `sidesOf`, `group`, `setSides`, `roofNumbers`, `formOf`, `linesOf`, `over`, `reachOf`, `ridgeOf`, `ridgeAcross`, `eaveOf`, `barOf`) and `RoofTool`, which extends `ShapeTool` and is the one tool the app has. It behaves as a roof tool only while the Roof tray is open. `src/studio/rooftray.js`; the knobs it shares with Shape are `NumberTray` in `shapetray.js`.
- **What an end is.** "Shorter than both its neighbours" was wrong: in H24 a 16 ft end stands beside a side of 14.8 ft. Now: an end is a side whose two corners turn outward, with the house behind it, over its whole width, deeper than the side is wide. Never two in a row; of a square, one pair. Where a wing runs through the house to a longer side and comes out beside a corner of it, that part of the side is an end as well, and the longest wing goes through (H1).
- **A gable over a part of a straight wall** was planned as a second roof. H1 cannot be made without it, so the kernel does it (`returns` in `slope.js`). In the data it is a corner that lies in one line with its neighbours, `by` null on that part. The two slopes of such a gable are the sides `'4-'` and `'4+'` of side 4: they have the pitch of the roof unless `by` gives them their own. `follow.js` (`inParts`, `outOfParts`) keeps the parts when walls move. SH78 moves a wall of the wing: the gable over it gets as wide. Two parts that both slope, at different pitches, are still refused.
- **By hand it is there already, in the plan:** press on the line of a wall and drag along it. The corners are then moved along the wall. In 3D, and joined to the dormer drag, it is still to come (steps 4 and 6). SH82 is still open.
- **One click cannot both pick a side and turn it.** The first click picks (its number can be typed), the second turns it. Above a bar that was just left on the slope, one click is enough, as the table says.
- **Set alike.** With nothing picked, the knobs and the bar change the sides that go up at the pitch of the whole roof; if there are none, the group that is longest together. Pulling the eaves changes all level eaves; pulling the edge of a gable changes the overhang of all gables (`rake`). With a side picked, only that one.
- **The bar.** Within 8 px of the slope it sticks to it and only marks a height, for the two rows with "click its upper part". Nothing is written until that click. A click on the bar asks for its height, in 3D and in the plan.
- **The ridge in the plan** is pulled sideways: it keeps its height, and the two sides get the pitches that lead there. In 3D it is pulled up.
- **A drag across a bare slope** does nothing for a roof on walls and moves a free one. The words "Drag across: dormer" are left out until there is a dormer (step 6).
- **The first press** offers a roof for each closed ring of walls that has none. The offer is no step: Esc or another tool leaves nothing behind. "Ends" is remembered in this browser. If there is a roof already, the press takes it. Walls that close round nothing get none any more (it was a strip as wide as the wall); the tray asks to close them or to draw the outline.
- **An outline drawn by hand** near closed walls (each corner within 18 in) is laid on their outside and rests on them. "Rest on the walls" does the same.
- **Shape keeps Slope** for things that are not roofs: it starts on the floor, without eaves or thickness. X with a roof in the hand still opens the Shape tray (repeat, wave, cut).
- **A typed number that cannot be reached** is taken as far as it goes, and a message says so.
- **Speed.** On H24 a pull of the bar shows in 7 ms (middle), 12 ms at the most, on the M1.
- **Tests.** SH76 to SH78 as above, SH77b (plan), SH77c (bar and clicks, the offer, two houses, a side of a court by hand), SH77d (drawn roofs, trays, speed), K23 (the numbers) and three more random kinds in K22. SH43, SH50, SH68, SH69, SH74 and SH75 make their roofs with the Roof tool now, because the button moved; what they check is the same. SH15 and SH63 did not need to change.
- **Left for later:** more than two pitches in a side cannot be set by hand; a court is still not made by "Over the walls", which covers it (the outline of the walls has no inner ring); the picture `plan-roofs.png` still shows the plan, not the tool.

### Step 4. Roofs meet · built 22 December 2026
New `src/roofs.js`, pure: `roofsOf(list) -> { parts: [{ id, mesh, faces }], edges, wrong, underAt }`, `runIn`, `partsByHeight`. `follow.js` `outlinesOf` gives a height per side; `solids.js` `shapesOn` leaves roofs to it; `solids-work.js` runs it when heavy; `carve.js` drops `seams` for roofs. Kept per roof and neighbours, so moving one dormer does not remake a far wing. An edit shows in under 0.1 s.
- **SH79** H9: the side ridge is lower and its valley stops below the main ridge. H8 the same with a T.
- **SH80** A wing at 84 in beside 108 in: Roof, click. Two roofs, the wing stops at the wall. Raise the wing: it climbs, then cuts valleys.
- **SH81** H2: saltbox, back shed and entry box. H3: main, bay and porch gables.
- **SH82** Gable over part of a straight wall, by one drag, in 3D too (the plan has it since step 3). Then random: 300 sets of 2 to 4 rectangles, heights and pitches; the five checks above on each.

How it came out, and what the contract had not said or had wrong:
- **Where it is.** `src/roofs.js`: `roofsOf(list, make)` -> `{ parts: Map(id -> mesh), run, rooms, open, notes, wrong, group, underAt(x, y) }`, `linesUnder`, `joins`, `under`, `REACHES`, and for `carve.js` `bellyOf`, `outlines`, `strip`, `column`. `solids.js`: `metOf(shapes)` gives that answer for a state, or null where no roof touches another. `partsByHeight` and `against` are in `follow.js`, because they are about walls. The kinds of edges are given by `linesOf` in `rooftool.js` (`eave rake ridge hip valley turn wall`), and `seenOf(sh, shapes)` is the roof as it is beside the others; `formOf(sh)` stays the roof alone, for the handles.
- **`meets`.** `slope.by[e] = { meets: true }`: no wall of its own, upright, no overhang unless it says otherwise. Changing the slope of that side never takes the mark away. It is worked out from the walls (`against`) and written into the step, also for a roof drawn by hand against a house.
- **A start height alone.** `{ p: [[-24]] }` is a side that starts 24 in lower, at the main pitch. Change the pitch of the roof and it goes along. A wall made higher or lower later moves the start of the side over it.
- **An existing roof is not split** when a part of its walls is made lower afterwards. Its side starts lower. Take the roof away and press Roof again to get two.
- **A thick roof in a thin one.** The end goes on until the top is hidden too, up to 48 in; past that it ends in a small step.
- **A wing past the corner of the house.** Where the wall of the house goes on as the wall of the wing, the wing's side runs straight on (no jog as deep as the wall), and only the part that lies against the house runs in. Two upright parts of one straight side may now reach out differently.
- **Between two gables, a wing that is longer along the house than it is deep leans on the house:** its high side is at the wall. That is what the entry box and the shed of H2 are. If it gets too high there, it ends in a wall and says so.
- **Walls.** Under an end that is open, the wall of the higher part rises to it. A corner of a high wall that belongs to a lower wall beside it is as high as the high one.
- **3D.** The eave, or the rim of a gable, is a line to drag in 3D as the wall line is in the plan: outward it is the eave, along it a gable over that part.
- **A roof on no walls has a number for how high it stands** ("Above floor"). A porch without walls (H3) needed it.
- **Two crossing roofs now meet.** They used to go through each other.
- **Tests.** `tests/bench/roofs.js` has the checks (`check`, `linesSay`), random sets (`run`) and a negative control (`apart`). Studio SH79 to SH82, **SH82b** (past the corner), **SH82c** (speed, five parts); kernel K24. The sizes of H2, H3, H8 and H9 with their sources are in `tests/studio/houses.json`. Pitches the sources do not give are marked "test choice" there.
- **Speed.** A new pitch on one of five roofs: about 7 ms. A wall moved under one: about 45 ms until it is on the screen. The far roofs keep the very mesh they had.
- **Not in it.** A roof that lies on a storey above (step 5). A lower part that goes round a corner of the house and is so deep that it rises above the eave does not run in on both sides: it ends in a wall and says so. Curved outlines meet as solids, but no side of theirs is carried on.

### Step 5. Whole buildings
`app.js` `finishStack` (240 to 243), `roofRings`, `roofSeat`; `levels.js` `slabsOf`; `analyze.js` (553 to 607, 781), `stairs.js` (59). The Roof press may write to more than one level in one step (`levelStep`).
- **SH83** Two storeys, the upper one smaller: one press roofs both. No skirt round the upper storey, no flat slab under the low roof.
- **SH84** H26 split level, meeting at two wall heights.
- **SH85** Flat ceiling, then one room open to the roof; area by clear height; a stair under a slope is flagged.

### Step 6. Dormers
`model.js` (`stands` on walls, its op and its refusals), `edit.js` and `shapes.js` `hangsOn` (a dormer moves, copies and is deleted as one, with its windows), `walls.js` (kept out of rooms), `rooftool.js`.
- **SH86** H5: one drag, then the front becomes a slope: hipped dormer, a real window in it.
- **SH87** H18: two gabled front dormers, the second by copy; moved along the slope, the hole follows. H13 shed dormer over the porch slope.
- **SH88** A dormer too high, and a shed dormer too steep, are refused in the words of section 6.

### Step 7. Layers and edges
`roofs.js` (`edges`, layers, trim), `card.js`, `rules.js` (values with status), `built.js` `partsOf`.
- **SH89** H1: fascia closed and mitred all the way round, with rakes; stepped fascia closed; gutter only at eaves.
- **SH90** Layers add up to the whole; lengths of hip, valley, ridge, eave and rake on H22 agree with hand geometry from its printed sizes and the chosen pitch.

### Step 8. Drawings, lists, IFC, and the exam
`render.js` (roof plan), `ifc.js` (366 to 376, 439), a Roofs list beside Rooms, checks in `trays.js`.
- **SH91** Roof plan of H1 against the HABS roof plan. H22: arrows and pitches.
- **SH92** IFC of H18 read back with ifcopenshell: IfcRoof with slabs, a roof inside a roof, areas equal to the list, windows in dormer walls.
- **SH93** Code advice is off at first; when on, shingles at 1.5 in 12 are named with fitting coverings, and nothing is blocked.
- **Exam:** all 26 houses, by pointer. Write down clicks, time, passed, failed and why. A failure is fixed in the general rule and tried on two other houses.

**First useful release:** steps 1 to 4. That is a correct roof on most one-storey and simple two-storey houses, with no dormers yet.

---

## 9. Left out of this round, said openly

- Rafters, trusses, ridge beams, loads, snow and wind. The framing layer is only a depth.
- Drawn caps, drip edge, flashing, vents, crickets and downspouts (counted or named, not drawn).
- Roof windows and skylights: they need an opening hosted by a roof side. Next after step 6; until then a Cut shape is a plain hole and is called that.
- A real chimney element. Cutting a hole for a block that only looks like a chimney would be a fake.
- Eyebrow dormers, curved and conical roofs, sagging or warped slopes, roofs over curved walls beyond flat pieces.
- Boxed eave returns, brackets, exposed rafter ends (H3, H11), standing seams, shingles as pieces.
- Porch posts: they wait for the Column tool. A porch roof can be made; it is drawn without posts and flagged "nothing holds it".
- Measured pitches for 23 of the 26 houses: no source prints them. A measured gambrel, a mansard and a ranch with a garage are still missing from the set.
- Checked code values.


## 9b. Repairs after two testers, 22 December 2026

One tester tried to break it, one drew six real houses. What changed in the rules:

- **Walls 5 ft high or more under a roof rise to it**, whatever they were set to (`carve.js`, `RAIL`). Lower ones are guards and stay.
- **Which roof runs into which** has one direction (`roofs.js`, `into(a, b)`; `against` is either way). A lower part that leans on a higher one does not make the higher one run into it.
- **Eaves shorten** where two walls stand too close for them (`slope.js`, `roomy`, `eaved`); the tray says so.
- **Outlines are made straight first** (`trued`): two corners in one place no longer stop a roof.
- **Copies.** `slope.on` of a copied roof names the copied walls. If not all of them were copied, the copy rests on none.
- **A wall in line with another.** Steps carry `line: 1` (as `arcs`, `cuts`): a wall that is dragged out of a line leaves the wall it was in line with where it stands. Old steps replay as before.
- **Ends: Front.** A roof that leans on a house can get a gable that looks out. The word is there only then.
- **A roof on no walls** stays when the wall behind it moves. That is said (`follow.js`, `leftBehind`).
- **Numbers.** 8, 8/12, 8 in 12 and 34 deg are pitches. A number that cannot be is refused with the reason and the range, and nothing changes.
- **Words in the tray.** Changes at is now New pitch from; Above it is New pitch; Starts at is Raised by; Overhang is Gable overhang. With one side picked, only the controls of that side show.
- **Marks to pull** are not shown through the house, and an eave's mark sits on a piece of that eave that is seen.
- **Along the outside** (Wall tray). The line drawn is the outside of the walls: once they stand, the middles go in by half the thickness (`src/face.js`). Curved walls stay on their middle, and that is said. The card of a wall has Length (its middle) and Outside.
- **Square on** shows the rest of the house behind the wall, pale (`elevation.js`, `house`).
- **3D.** Doors have a leaf, frame and lever, windows a frame (`built.js`, `fittings`); roofs have a tone of their own; the light does not depend on the tool.

Tests: SH82d to SH82n by hand; SH82w (39 written houses) and SH82x (104 random ones) with their walls, through `tests/bench/roof_houses.js`.

**Still open.** Of the 39 written houses, 11 are not clean: `ang37`, `a37`, `a109`, `s26` (the sheet check counts one or a few places twice), `h72`, `h211`, `h258`, `d394` (a line drawn twice), `d308`, `d348` (the cover check), `h255` (one line of sight of 22,500 gets out). They are odd made-up houses, most of four or five parts, and SH82w names them. Of the 104 random houses, one fails the cover check by 64 sq in. Posts under a porch wait for the Column tool.

## 10. For the owner

1. **What the first click gives.** Recommended: slopes on all sides, with "Ends: Gable" one click away, and Stroom remembers your last choice. The other way is to start with gables.
2. **Rooms under a new roof.** Recommended: a flat ceiling with an attic above, and one click to open a room to the roof. The other way is open rooms, as now.
3. **What ships first.** Recommended: steps 1 to 4, then dormers. The other way is to wait until dormers are in.
