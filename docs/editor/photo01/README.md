# PHOTO-01: the photographed bay, built with today's editor

2026-12-21, on `a591c0e`. The geometry files are the same on local `main` (`b65f586`). **Evidence only: no app code was changed.**
Reference: the owner's picture of a limestone arcade (the part in the orange box). It is not in the repository. **Sizes of the reference bay are
estimates** scaled from it, with a door taken as 8 ft 6 in. The other fronts are test drawings, not real buildings.

## The bay is not finished, and cannot be today
| In the picture | What today's editor does |
|---|---|
| **The flare**: a small arch at the glass that sweeps out to a much larger one at the ledge | **Not possible.** An opening is the same size front and back. Making only the outer arch wider gives a square step. That is a stand-in and is not counted |
| **The bronze frame in the arch**: rails, uneven posts, edge frame | **Not possible.** Arched glass has no frame, posts or rails. A curtain wall has them, but is a rectangle, with evenly spaced posts only and solid wall above its door |
| **A pier that widens as it rises** and meets its neighbour | **Not possible.** A pier is what is left of the wall between two holes, or a wall of one thickness and one height |
| **The shaped ledge underside, softened edges in section** | **Not possible.** A slab has a thickness and square edges. Wall corners can be rounded in plan only |
| **Threshold, paving, a base under 12 in** | **Not possible.** An entrance must start at the floor; the lowest wall is 12 in |
| **Limestone, its joints, bronze** | **Not possible.** Nothing has a material |
| The rounded corner bay | **Not tried.** This is one straight bay. DETAIL-01 has the corner |

![Close up](close.png)

**What does work:** the arch as a true outline, glass 3 ft behind the face, a pair of doors of a typed size, the open arch in front, the ledge 4 ft past the
pier with its railing, the upper wall set back, and all of this on the other fronts too.

![The other fronts](fronts.png)
![Sections](sections.png)

Every operation, with its IDs, result and reason: [log.md](log.md). Over the seven drawings: 105 worked, 29 partly, 26 blocked, 21 notes. The same gap is
counted once per drawing, so these are not 26 different gaps.

## The blocked steps come down to six missing abilities
| Ability | Unlocks here | Must it survive into IFC? |
|---|---|---|
| A. An outline that is drawn, edited and pointed at | any head shape, shaped slab edge, pier section, base | Yes |
| B. A solid made between outlines, along a line | flare, widening pier, ledge underside, sloping threshold | Yes, as a solid. Its recipe will mostly not |
| C. Cutting and joining solids in 3D | flares that meet each other, the ledge and the wall | Yes |
| D. Softened edges | pier and ledge edges | Yes, as a solid |
| E. Any outline divided into frame, posts, rails, panes and doors | arched bronze glazing, glass over the door | Yes, as separate named parts |
| F. Things that follow each other | glass follows the arch, crown follows the storey | No. IFC carries the result |

Material is a seventh, not geometry. Joint pattern and grain are for display; the name of the material must survive.

## Later edits
On five fronts (reference, storefront, wide arch, unequal bays, curved): cancel in mid-pull, undo, redo, save, reopen and one more edit after reopening all worked, exactly.
Not run on the curtain-wall and separate-pier versions of the reference bay. On the curved front, moving the opening, wall and ledge was not run.
What does not follow: the glass when the outer opening changes, the ledge when the wall moves, the crown when the storey gets higher.

## IFC, read by another library (IfcOpenShell)
- 14 files, two levels for each of seven drawings. Every wall and slab is a closed solid.
- 6,000 points in and around the walls of each file: in solid wall in the app and in the file? No disagreement more than ½ in from a face. At most 25 of 6,000 differ at
  all, on the curved front, where the app draws curves as short flat pieces.
- Control: with a file moved 3 in on purpose, the same check finds 285 to 736 wrong points. So it can fail.
- **The curved front passes**, arch and all. Its cut wall is a faceted shape there, not an arch anyone can edit.
- **Missing in the file:** a door inside glass is not a door object (`IfcDoor`). Only the curtain wall's door is.
- Not opened in Revit, Archicad or Rhino.

## Faults found
| | Fault | Evidence |
|---|---|---|
| 1 | **Undo skips a storey height.** Cmd+Z takes back the last *drawing* edit instead. The same will be so for slab thickness and level name, by the code; not tried | edit log, "the storey 2 ft higher"; `setLevelHeight` is outside the history |
| 2 | **A typed distance is ignored without a word** when the opening overlaps another | `wireOpenExtra`: no free stretch, so it returns |
| 3 | **Two openings in line do not follow each other** | edit log, "the outer opening 1 ft wider" |
| 4 | **A low wall on an open terrace gets its own strip of roof**, floating above it | visible in the pictures; `footprint` leaves out railings only |
| 5 | **The IFC window once did not open** within 30 s, and nothing was said. It opened in every run since. Cause not proven; the button has no message for a file that fails to load | one run of the curved front |
| 6 | From DETAIL-01, not fixed since and not tried again here: a glass wall on a higher level is drawn 8 ft high when seen from Level 1 | `../detail01/README.md` |

## Run it
`OUT=folder python tests/bench/photo01.py build NAME`, then `edit NAME`, then `photo01_check.py OUT NAME X X2` with IfcOpenShell. Names: ref, curtain, piers, store,
segment, unequal, round. What comes next: [the geometry plan](../../plan/geometry-roadmap.md).
