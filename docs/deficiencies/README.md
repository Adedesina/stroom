# Try and fail: status after run 3 (18 Dec 2026)

Two buildings drawn in Stroom with **mouse and keyboard only** (`tests/bench/`). Run 1 found 14 failures; this page says
where each stands. Run 1's full list is at the end. Everything below is in the working branch, not yet released.

![SEDIMENT Level 4, repeated on five linked levels](shots-run2/S5-3d.png)

| | Run 1 | Run 2 |
|---|---|---|
| Rec centre: corners, aimed at and drawn | 11 to 13 ft apart | 0.3 ft apart |
| Rec centre: arena storey | refused | 45 ft |
| Rec centre: courts | 12 closed rooms | 6 named floor markings, in one room |
| Rec centre: running track round a void | no tool | 8 clicks |
| SEDIMENT: 18 doors | 34 s | 3.1 s |
| SEDIMENT: 4 more floors | all broken, 0 rooms | all 109 walls and 18 doors on each, in 0.15 s |
| SEDIMENT: partitions within 3 in / 12 in of the reference | 57 / 81 of 102 | 59 / 82 of 102 (no real change) |

## The whole tower, 13 floors (2026-12-19)

SEDIMENT, every floor drawn from its own reference level with mouse and keyboard, at its real address (110 E High St,
Oxford OH). No public parcel source covers it, so there is no lot line, and Stroom says so. Saved, closed, reopened and
measured from the reopened copy. Inches; "within" means within 3 in.

![The tower](sediment-tower/tower-3d.png)

| Level | Height, reference / drawn | Outline, worst | Walls within | Openings within | Furniture within | Atrium edge, worst | Floor slab, sf | Stairs up |
|---|---|---|---|---|---|---|---|---|
| L1 | 177.2 / 177 | 0.2 | 70 / 70 | 6 / 7 | 0 / 0 | none | 18,043 | 2 + 2 lifts |
| L2 | 137.8 / 138 | 0.2 | 70 / 70 | 3 / 3 | 0 / 0 | none | 17,778 | 2 |
| L3 | 139.4 / 139 | 1.9 | 135 / 135 | 17 / 18 | 156 / 156 | 0.9 | 16,355 | 2 |
| L4 | 139.4 / 139 | 1.9 | 132 / 132 | 17 / 18 | 155 / 155 | 0.9 | 13,626 | 2 |
| L5 | 315.0 / 315 | 1.4 | 214 / 214 | 1 / 1 | 0 / 0 | 0.8 | 13,295 | 0 |
| L6 | 139.4 / 139 | 1.9 | 142 / 142 | 22 / 23 | 209 / 209 | 2.7 | 18,480 | 2 |
| L7 | 139.4 / 139 | 1.0 | 142 / 142 | 22 / 23 | 209 / 209 | 2.5 | 16,957 | 2 |
| L8 | 139.4 / 139 | 2.0 | 245 / 245 | 24 / 28 | 297 / 297 | 2.1 | 21,388 | 2 |
| L9 | 139.4 / 139 | 2.0 | 245 / 245 | 24 / 28 | 297 / 297 | 2.2 | 21,389 | 2 |
| L10 | 139.4 / 139 | 2.1 | 253 / 253 | 31 / 38 | 385 / 385 | 2.6 | 25,619 | 2 |
| L11 | 139.4 / 139 | 1.2 | 294 / 294 | 34 / 35 | 403 / 403 | 2.7 | 25,616 | 2 |
| L12 | 139.4 / 139 | 1.4 | 288 / 289 | 36 / 39 | 423 / 423 | 3.0 | 28,124 | 2 |
| L13 | 139.4 / 139 | 1.4 | 288 / 288 | 36 / 39 | 423 / 423 | 2.6 | 28,132 | 0 |
| **All** | | | **2,518 / 2,519** | **273 / 300** | **2,957 / 2,957** | | | |

**What is off.** One wall: L12's atrium edge, 3.04 in at its worst point. 27 openings (`tests/bench/reconcile_openings.py`
lists each with the clear wall the reference leaves beside it):

- 21 overlap a wall in the reference itself. One door on every floor with hotel rooms runs 12 in into a wall (10 doors);
  10 more cut about 2 in into a rounded bathroom corner; L1's door_23 is 94 in wide on a 35 in pier.
- 6 doors (L10, L12, L13) stand in a gap under 40 in wide. Stroom keeps 2 in of wall each side of a 36 in door, so
  it put them in the next free stretch, 45 to 47 in away. Whether to allow less, with a warning, is the owner's call.

**Left out.** The reference has no stair through L5 and the lifts skip it, so neither does the first drawing (the corrected copy has one, see the third pass). The roof is flat.
**Not shown.** Stroom's red marks on these floors were not worked through; many are the design's (rooms with no door).

**Found on the way, now fixed in Stroom.** A crash lost minutes of a big drawing (SV03). Doors were kept up to 18 in away
from a wall that runs smoothly into a curve (DR04). Furniture on big floors dropped slowly.
**Found in our own checks.** The level table never compared floor areas, so corners left open by 1 to 2 in on five floors
passed while floor was missing from L4, L8, L9 and L10. The outer ring is now checked on every floor.

## The audit, floor by floor and the roof (2026-12-19, second pass)

[`sediment-tower/audit.md`](sediment-tower/audit.md) is written by `tests/bench/audit_tower.py`: every floor against the
reference, each line present, missing, incorrect or unverified. `tests/bench/repair_tower.py` writes the corrected copy it
measures. The first drawing is kept as it was; both project files are on the owner's machine, not in the repository.

![The corner, before and after](sediment-tower/corner-before-after.png)

**Where the arc was lost.** The reference, the drawing and the stored path were all curved. Stroom put one straight pane
between each pair of mullions, 60 in apart, and the corner is 73 in long: one pane, a diagonal. The glass now follows the
path. The audit then found a second, smaller fault: the corners had been clicked through three grid points, so they were
near a rounded corner and not true arcs (up to 7 in out in radius). "Corner radius" is the general cure; all 84 are now true arcs.

**Fixed in Stroom on the way:** slab thickness (was always 12 in; the reference has 19.7), bedrooms facing a terrace,
nightstands, king beds, and changes back to a default that were lost on reopening.

**Corrected on the copy only:** slabs, corner radii, the lifts (10 in off, and stopping at Level 5, which the reference passes).

![Labels at five zooms](sediment-tower/labels-five-zooms.png)

## Corners reopened, and the stairs from Level 5 to Level 6 (2026-12-19, third pass)

**Why the corners still looked broken.** The build decides, not the file: an older Stroom shows the diagonal with either
project file, the current one shows the arc with either. Close up, the current one still had a real fault: where the curved
glass met the straight glass, a solid block about 4 in long and two mullions. There is now one mullion and no block (CR02).
The last 12 corners were 1.0 to 1.5 in off because the straight outer walls beside them were off their lines. On the copy
those walls are now on the reference's lines. Chamfers and square corners are untouched.

![Corners, before and after](sediment-tower/corner-3d-before-after.png)

[All 44 outer corners, Level 3 to 13](sediment-tower/corners-all-levels.png). All 84 wall and terrace corners pass; what is
left for Stroom is one atrium edge on Level 12, 3.03 in off against a limit of 3 (listed twice in the audit).

**Found on the way, fixed in Stroom.** Moving a wall deleted a column drawn along it (W22). Level 5's floor outline was in
34 pieces, because an outline could not close where two walls run smoothly on from each other; it is now one.

**The stairs.** Level 5 is 315 in tall and a flight may rise 151 in, so a stair that turns once cannot do it. A U stair can
now go round more than once (ST06). Two were added on the copy, over the ones arriving from Level 4: 41 risers of 7.68 in,
flights of 11, 10, 10 and 10, at most 84.5 in each, 80.1 in of headroom at the lowest point. This is an owner's decision;
the reference has no stair there.

![The stairs in plan](sediment-tower/stairs-L5-L6-plan.png)
![The stairs in 3D](sediment-tower/stairs-L5-L6-3d.png)

Stroom checks stairs against the house code (IRC, recalled). See the code list below for what a hotel needs.

## A door from each stair to Level 5 (2026-12-19, fourth pass)

An owner's decision, on the corrected copy only: one 36 in door per stair. The reference has none. Nothing else was edited.

![Both routes in plan](sediment-tower/doors-L5-plan.png)
![Both doors in 3D](sediment-tower/doors-L5-3d.png)

| | Upper stair | Lower stair |
|---|---|---|
| Where | West wall, between the stair and the curved wall | West wall, in line with the doors on Levels 4 and 6 |
| Opens | Out, away from the landing | Out, away from the landing |
| Nearest wall to the swing | 18.3 in (the curved wall) | 20.7 in |
| Landing depth (stair is 44 in wide) | 44.6 in to the curved wall | 47.2 in |
| Narrowest point outside, on the way to the atrium ring | 42.5 in | 39.7 in |
| Landing to the ring | about 20 ft | about 26 ft |

The blue lines are the shortest way with 17 in clear each side; the dashed line joins the two along the ring.

**Found on the way, fixed in Stroom (DR05).** A showroom partition lies hidden inside the upper stair's wall, and Stroom
refused the door because of it. An opening now goes through a thinner wall hidden in its host. The partition is not edited.

**Hotel code, not settled.** Stroom does not check the IBC. "Recalled" means not read in the code text.
- **Door swing.** Doors that serve 50 people or more must open the way people leave (the 50 is recalled). This floor is
  about 13,200 sf, so about 220 people at 60 sf each (recalled). Both doors open against that. Opened inward, a 36 in leaf
  leaves 9 to 11 in of landing where half the required width (22 in) must stay clear. Meeting both needs a deeper landing or a recess.
- **Risers** are 7.68 in; the limit is 7 in (IBC 1011.5.2, from secondary sources).
- **Passages** of 39.7 and 42.5 in are under 44 in (recalled).
- **Door width** looks fine: about 34 in clear from a 36 in leaf, 32 in needed (IBC 1010.1.1).
- **Step-free access.** Neither lift stops on Level 5, as in the reference, so these stairs are the only way up from below.
- **Not modelled:** fire ratings, door closers, refuge areas, travel distance.

## The test every tool had to pass

Owner's question: *if this was in another project, would this be the best way to fix it?* So no tool here knows what a
court, an atrium or a hotel floor is.

| ID | The narrow fix, rejected | What was built | The same tool elsewhere | Status |
|---|---|---|---|---|
| D-006 name a room | a list of hotel and gym rooms | a name and a use on any room; people counted from a sourced table | classroom, ward, shop, plant room | done (GT01) |
| D-007 open a floor | an "atrium" tool | a switch on any room: **open to below** | house stair hall, double-height living room, light well, shaft, mezzanine edge | done (GT02, GT09) |
| D-008 typical floor | copy a hotel floor | **repeat any floor**, linked or separate; a linked level can leave | flats, offices, wards, classrooms, parking decks | done (GT03) |
| D-009 tall storey | allow 45 ft | 7 to 200 ft | hangar, warehouse, church, theatre | done (GT04) |
| D-010 a court | a "court" in the tray | **your own piece**: any name and size; 0 high is a mark on the floor | parking bay, pallet rack, hospital bed, machine, rug | done (GT06) |
| D-013 terrace | a slab-offset slider | a **guard**, a fourth kind of wall; past the glass it makes a terrace and the slab follows | balcony, roof deck, loading dock, gallery edge | done (GT07) |
| D-014 doors | add 36 in | any typed width; over 48 in it is a pair; the next door is the same size | clinic, school, shop front, garage | done (GT05) |
| D-011 lift, shaft | | **a lift tool**: one lift for every floor, with stops you can skip; a shaft is a room opened on each level | every building over two floors | done (LF01 to LF04) |
| D-012 free curve | a "wave" or "atrium edge" tool | **a curve through any points**, one wall, open or a closed loop | garden wall, reception desk, pool, bending corridor, undulating facade | done (CV01 to CV06) |

![The atrium edge, one wall through 16 points](shots-run3/S2b-atrium.png)

## Also found and fixed on the way

- Curves made a big floor slow (18 doors took 54 s). The wall solver compared every wall with every other; it now skips those far apart, and the doors take 4.9 s with 30 more walls.

- With a large site loaded, walls and railings showed through the roof in 3D (lines were lifted by a share of the view depth: several feet).
- A wall standing free inside a floor counted as a second piece of slab, so slab areas were too high.
- "Add level above" would have copied a terrace's railing, and the slab above would have covered the terrace.

## What is still not shown

- **Curves**: all 30 of SEDIMENT's curved walls are drawn (run 3). 29 are plain quarter-rounds, three clicks each: 27 within 3 in of the reference, the worst 3.5 in. Run 1 and 2 said no tool could draw them; that was wrong, the arc tool probably could and was never tried.
- **The atrium edge** (105 points in the reference) is one closed loop from 16 clicks, 8.3 in off at its worst. Clicks land on the 6 in grid; nobody has adjusted the points afterwards.
- SEDIMENT's facade, waves, lift, furniture and core stairs are not attempted.
- **Rec centre**: one hall and a track, not the 284,200 sf programme. One of the six courts sits across the curved wall, and Stroom says so.
- SEDIMENT's red marks are real: 18 doors were drawn for 32 rooms, so most rooms have no way in.
- The scripts measure clicks and time, not whether a newcomer would find the tool.
- The people counts read IBC Table 1004.5 through Washington State's adoption. Uses that table does not list show no count; a court uses the nearest listed one and says so.
- The 42 in guard height is recalled, to verify. Houses (36 in) are named in the rule, but every guard is checked against 42.

---

# Run 1, as it was found (Stroom v0.10)

Two buildings attempted in today's Stroom (v0.10) with **mouse and keyboard only**; nothing was fixed along the way.
Scripts: `tests/bench/` (`user.py` refuses any script that writes to the model). Logs: the two `*-run1.json` files here.

| Attempt | How far it got |
|---|---|
| **Rec centre**, Harris County parcel 1298040010004 (Cypresswood, Houston; owner's choice) | one curved mass of 45,038 sf (the programme is 284,200), 2 levels, 12 "courts" that are really closed rooms |
| **SEDIMENT Level 4** (reference: Floorform) | outline with 4 round corners; 102 straight partitions clicked, 57 within 3 in of the reference and 81 within 12 in; 18 of 18 doors; 0 of 30 curved walls; no lift, atrium, curtain edge or terrace; 4 levels above, all broken |

![SEDIMENT Level 4, attempt 1](shots/S3-doors.png)

## Ranked failures

**Broken** (it should work today):

| ID | What you are trying to do | What happens | Evidence and cause |
|---|---|---|---|
| **D-001** | start at an address with no county parcel (SEDIMENT's own: 110 E High St, Oxford OH) | the canvas is dead: nothing shows, nothing draws. "Fit the plan" and reloading the page do not bring it back | `S0b-site.png`. Zoom is infinite: with no lot and no walls, `fitSite()` frames a 0 x 0 box (`OPEN_SITE` is 0 by 0) |
| **D-002** | add a level above a plan with small round corners | corners go missing, so every level above is open: 0 rooms, a 166 sf slab on a floor of about 12,600 sf | `S4-level-above.png`. `outsideWallOps()` skips curve facets shorter than 3 in, so a 2 ft radius corner is not seen as an outside wall |
| **D-003** | add doors on a real-size floor | about 1.9 s per door at 109 walls (18 doors, 34 s) | CPU profile: 87% in `feasibleBand()`, which re-analyses the whole floor many times whenever a wall is selected |
| **D-004** | see the highway that shapes the site | 0 buildings, no interchange | the app asks for 120 m around the lot's middle and the server caps at 250 m; this lot is 1,126 x 1,543 ft |
| **D-005** | click a corner while zoomed out | corners landed 11 to 13 ft from where they were aimed at on the whole-lot view; on the hotel floor 21 of 102 walls were over 12 in off, some tilted | snapping reaches 10 pixels whatever that is in feet (25 ft on the whole lot). It did show a guide, but nothing said how far the point moved |

**Missing** (no tool for it):

| ID | What you are trying to do | What happens | Blocks |
|---|---|---|---|
| **D-006** | say what a room is | 28 of 31 hotel rooms are called "Hall"; there is no field to name or type a room | both |
| **D-007** | open a floor (atrium, hall, running track) | no tool | both |
| **D-008** | repeat a typical floor | only the outside walls are copied; rooms and doors are not | SEDIMENT |
| **D-009** | make a 45 ft arena storey | refused: "between 7 and 30 ft" | rec centre |
| **D-010** | place a court | 13 pieces in the tray, all for a house; a court drawn as walls becomes a room | rec centre |
| **D-011** | place a lift or a shaft | no tool | both |
| **D-012** | draw a free curve (the waves, the atrium edge) | one arc per wall; nothing runs a curve through points. Following the lot's curve snaps to its corners, not along it | both |
| **D-013** | push a slab past the glass (1.8 m terraces) | the slab only follows the walls | SEDIMENT |
| **D-014** | use 36 in doors by default, or pairs | new doors are 30 in; the largest is 36 in | both |

## What this run does not show

- Not attempted: SEDIMENT's 155 furniture pieces, core stairs, its other levels, columns; the rec centre's roof, oculus and facade.
- SEDIMENT was drawn on the Houston lot as a stand-in, because of D-001.
- The partitions were clicked from one zoom level (1 pixel is about 2.4 in). A person zooming in would place them better.
- Scripts measure clicks and time, not whether a newcomer would find the tool. The cold-agent test comes later.

## Verdict on the core

Every failure is a contained fault or a missing tool. Nothing here points at the op log, the levels or the wall
geometry, which supports staying inside today's Stroom. **Fix first: D-001 to D-005, then D-006, D-007 and D-008.**
The remaining protocol steps (precedents, simpler interaction, controls, regression test) are filled in per card as each is built.
