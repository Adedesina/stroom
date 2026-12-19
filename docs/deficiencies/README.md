# Try and fail: run 1 (18 Dec 2026)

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
