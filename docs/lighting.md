# Lighting: what others do, what Stroom does, and how it is worked out
27 Dec 2026. "Second hand" means a page that quotes or puts in its own words a source that was not read itself. "Recalled, to verify" means nothing was looked up.

## What others do
| Program | What it is good at | What was taken from it |
| --- | --- | --- |
| [DIALux](https://www.dialux.com/en-GB/indoor-lighting), Relux (recalled) | Real light: files of the makers, light that bounces, colored maps, a target for every room | The light map, a target beside the result, lights in groups with scenes |
| [Revit](https://help.autodesk.com/cloudhelp/2019/ENU/Revit-Model/files/GUID-60EC93DB-5194-4334-9D61-B17850CE3BC1.htm) | Lights in a ceiling plan, schedules, an average for each room by the lumen method | The list with types and numbers; its worked example is one of the tests |
| [Chief Architect](https://www.chiefarchitect.com/support/article/KB-00608/adding-light-fixtures-and-other-electrical-objects-to-a-plan.html) and [Home Designer](https://www.homedesignersoftware.com/support/article/KB-00355/preventing-switches-from-automatically-converting-to-3-way-switches.pdf) | Made for houses: click a light, click a switch, and switches turn three-way by themselves | S, S3 and S4 are worked out from how many switches share the lights, never set by hand |
| [Cedreo](https://cedreo.com/blog/electrical-symbols/), Planner 5D, Coohom (recalled) | Fast pictures of a room at night | The night view, one press away |
| AutoCAD, Visual Lighting (recalled) | Symbols on a ceiling plan; point by point sums | Symbols, letters and dashed switch lines |

What none of the pages that were read shows in one place, for a house: pick a room, be offered a layout, see its footcandles, and stand in it at night with each switch on or off.

## Signs on the plan
Circles for lights, S for a switch, S3 and S4 for three-way and four-way, a curved dashed line from a switch to its lights: [Archtoolbox](https://archtoolbox.com/electrical-plan-symbols), [House Plans Helper](https://www.houseplanshelper.com/lighting-symbols.html), [MT Copeland](https://mtcopeland.com/blog/guide-to-common-electrical-blueprints-symbols). There is no single set that all use, so the sheet always carries its own list of signs.

## How much light
The figures below are for people of 25 to 65. They come from the IES Lighting Handbook, 10th edition, table 33.2, as printed in a [guide of the US Department of Energy](https://www1.eere.energy.gov/buildings/publications/pdfs/building_america/strategy_guideline_high_perf_lighting.pdf). Second hand.

| Place | Footcandles | | Place | Footcandles |
| --- | --- | --- | --- | --- |
| Kitchen, in general | 5 | | Bathroom mirror | 30 (40 on the face) |
| Counter where food is cut | 50 | | Shower or tub | 5 |
| Sink, cooktop | 30 | | Bedroom, dressing | 5 |
| Dining, everyday | 10 | | Walk-in closet | 30 |
| Living room | 3 | | Hall | 3 |
| Family room | 10 | | Stairs | 5 |
| Desk, laundry | 20 | | Garage | 5 |

Other sources ask for much more: [Penn State](https://courses.ems.psu.edu/egee102/node/2363) gives 10 to 20 for living rooms and bedrooms, 30 to 40 for kitchens. **The sources do not agree.** So Stroom has aims of its own between the two, near the low end: kitchen 30, bath, desk and laundry 20, living, dining, bedroom and closet 10, hall, stairs and garage 5 (`litRooms` in `src/rules.js`). The handbook's figure stands beside it when a room is tapped. The aim of any room can be typed over, and eyes over 65 need about twice as much (recalled, to verify).

Layers matter more than an even grid: general light, light for a task (counter, mirror, desk), light on a thing or a wall, and lamps one looks at.

## How it is worked out
- A lamp sends its lumens out in a cone. In a beam of angle B the light falls off as `cos^m`, with m chosen so that it is half as strong at the edge of the beam: `m = ln 0.5 / ln cos(B/2)`, `I0 = lumens x (m + 1) / 2 pi`.
- On a flat place at distance d: `footcandles = I x cos(angle) / d^2`, in feet. Counted for every 6 in cell (every second one on a large level), on the floor or 30 in above it.
- Walls block light. Openings without a leaf and glass walls let it through. **Doors count as closed.**
- What walls, ceiling and floor send back is one figure for a room: what lands on them, times what they return, over `area x (1 - what they return)`. Ceiling 80%, walls 50%, floor 20%.
- 85% of the lumens are counted, for age and dust.
- **Left out:** furniture, shadows of things, daylight, measured files of the makers. Good enough to compare layouts and find a dark corner. Not for an approval.

The tests (`tests-lighting.html`) hold it against sums done by hand: straight below, at 45 degrees, twice as far, everything that lands on an endless floor adding up to the lumens, and Revit's example.

## The house at night
Each lamp lights only its own room (and rooms open to it), with the same cones as the map, plus the one figure for bounced light. There are **no shadows, no reflections in mirrors, and no light through windows onto the ground**. The brightness is set to look right, as a camera would; it is not a measurement.

## What the code asks (advice, off until Code is switched on)
The text of the National Electrical Code was **not read**. These are second hand, and a town may have its own rules.
- A light on a wall switch in every room one lives in, kitchen, laundry, bath, hall and garage; in a bedroom or living room a switched outlet may stand in; a light outside each door to the ground: 210.70(A), as put by [Saint Paul](https://www.stpaul.gov/sites/default/files/2023-06/DSI.Bldg_Electrical_Checklist%20Dwelling%20Unit%20Rough%20In.pdf).
- A stair of six risers or more is switched at each floor: [EC&M](https://www.ecmweb.com/national-electrical-code/quizzes/article/55240961/code-quiz-interior-residential-stairway-switches).
- In a clothes closet 12 in clear of what is stored, 6 in for a recessed light, no open bulb and no pendant: 410.16, as put by [Herriman City](https://herriman.gov/uploads/files/1415/ClosetLights.pdf). What counts as storage is recalled, to verify; Stroom takes the closet runs that are drawn.
- Nothing hanging within 3 ft of a tub, up to 8 ft over its rim: 410.10(D), as put by [IAEI Magazine](https://iaeimagazine.org/electrical-fundamentals/residential-lighting-under-the-nec-why-lighting-isnt-located-in-one-spot/). The same page covers the neutral at a switch (404.2(C)) and outlets with ground fault protection (210.8). Stroom checks neither.

Until a drawing has its first wired light or switch, nothing is said. No tick is ever shown for lighting: it only says what it found missing.

## Where things hang
- Downlights: about half the ceiling height apart, half of that from the walls ([Home Depot](https://homedepot.com/c/ah/recessed-lighting-layout/9ba683603be9fa5395fab90c18f7401), [InspectApedia](https://inspectapedia.com/BestPractices/Light_Fixture_Spacing.php)). A rule of thumb; the beam matters more.
- Pendants over an island: lower edge 30 to 36 in over the counter ([Rejuvenation](https://rejuvenation.com/pages/lighting-project-guide)).
- Sconces at a mirror: middle 60 to 66 in up ([Hubbell](https://blog.hubbell.com/en/progresslighting/hanging-heights-high-low-or-somewhere-in-between)); others say up to 70.

## Not done
- Files of the makers (IES LM-63, `.ies`): a light has a plain cone, not its measured shape.
- Circuits, breakers, boxes and wire sizes. The dashed line says which switch works which light, not where the wire runs.
- Outlets, among them a switched one for a lamp with a plug.
- Shadows and reflections at night.
