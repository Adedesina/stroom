# DETAIL-01: one street corner bay with the tools Stroom has today

Evidence only. No new feature, no change to the app's code. Everything was drawn with the mouse and keyboard on blank or copied files. The sections are cut from the solids the app itself draws, with the id of each object in `data/*-section.json`.

![Two attempts, each with a section through the opening and one through the pier](corner-bay.png)

Top: one wall 4 ft thick, with glazed arches. Bottom: a 2 ft wall with open arches and a curtain wall 4 ft behind it. Bays 13 ft 6 in, storeys 17 and 15 ft. The ledge stands out 4 ft from the line of the wall: **a stand-in, the owner has not chosen it.**

## From the pavement up

| Step | Today | What it is |
|---|---|---|
| Pavement, door threshold | Partly | Floor and street are both at 0. No step, sill or threshold piece |
| Door | Yes | 8 by 16 ft pair in the arch, with its own frame |
| Recessed two-storey glass | Yes | One opening through both levels, 2 ft back from the street face |
| Slab behind the glass | Yes | It stops at the back of the glass |
| **Dark transom at Level 2** | **No: the first step that stops** | The glass has a 1 ft gap at the floor and nothing covers the slab edge |
| Frame around the glass | No | Only the door has one |
| Pier that opens out | No | A wall goes straight up; it has thickness and height, no outline in section |
| Ledge, round in plan | Yes | A level on top with a low railing |
| Ledge with a rounded underside | No | A slab has a square edge |

The curtain wall does have posts and rails, but it is no way round: it stops at each floor, the slab runs through it to the street, and above a door it is solid up to the ceiling.

## Smallest reusable remedy for the first step

Give any glazed opening the posts and rails a curtain wall already has, and one more choice: **cover the floor edge**, a rail as deep as the slab wherever a floor passes behind. It would work for any opening, not only arches, and would follow the slab if its depth or height changes. Not built.

- **For:** no new kind of object, and the settings exist already.
- **Against:** bars have to be cut to the curve of an arch, in 3D and in IFC, and old plans must open without them.
- **Instead:** a separate transom object. Freer, but it would not follow the opening or the floor.

## The general operation, on three fronts

After each edit: cancel, undo, redo, save, reopen, and the next edit made on the reopened copy.

| | Sediment, High Street | Blank storefront | Blocked opening |
|---|---|---|---|
| Structure | 10 arches, 18 piers, two levels | 4 rectangular windows and 3 doors, two separate rows | One off-centre entrance with a wall standing in it |
| Count | 10 to 8 | Windows 4 to 3, doors untouched | 1 to 3 |
| Outline | Rise 5 ft 2 in to 3 ft | Rectangle to semicircle | 7 ft to 5 ft wide |
| Support moved into an opening | A pier: 7 of 8 cut on Level 1, marked, nothing else moves | A wall added later, then moved: 5 of 6, marked | The wall: 2 of 3, marked |
| Count again | 8 of 8, each 10 ft 3 in instead of 10 ft 4 in | 6 of 6 | 3 of 3 |
| Cancel, undo, redo, reopen | Exact, 4 of 4 | Exact, 4 of 4 | Exact, 4 of 4 |
| Openings on the other walls | Poplar unchanged, 4 of 4 | none | none |
| Entrances | Same ids, size and swing | Same | Same |

![Elevations, before and after](elevations.png)
![Sediment, before and after](sediment.png)
![The two test fronts, before and after](two-test-fronts.png)

**An entrance may move when places are chosen again.** After the pier was moved, one Sediment entrance went 13 ft 5 3/8 in. Stroom shows this in red on the elevation before it is confirmed.

**IFC, read with IfcOpenShell:** every hole is there, within 0.001 in of the app, and no other wall runs into one afterwards. With the holes shifted 20 in on purpose, the check reports it.

## What is separate already, and what is not

- **Outline and filling: separate.** Glass or open can change without touching the outline.
- **Door: not separate.** It belongs to the glass. An open arch can't have one.
- **Fixed supports: separate from the row.** They stay put and are marked when they are in the way.
- **Piers owned by the row: do not exist.** And the piers on Level 1 and Level 2 are different walls: moving one leaves the other.

## Gaps found

1. **An entrance inside an opening is not a door in IFC.** The storefront has 3 doors in Stroom and none in the file; its glass is there. The export window says so.
2. **Repeating an entrance repeats the opening, not the door.** 1 of 3 got one; the others were made by hand.
3. **"Clear" allows touching.** Storefront windows were offered hard against the door frames. There is no smallest space to keep.
4. **A fault:** with Level 1 open, a curtain or glass wall on a higher level is drawn with 8 ft of glass and solid above. `levelState` in `src/app.js` puts the storey's height on a copy, and `levelGeo` measures the original. Not fixed here.
5. A door wider than its opening keeps its old number: 6 ft in a 5 ft opening. It is drawn at the size that fits.

## Supported today

Straight walls; rectangles, segmental, semicircular and elliptical arches; one width per row; glass, open, or glass with one door; openings through several levels when the walls line up; supports that are walls or columns.
Not covered: rows round a corner, uneven widths, supports that lean or change width. Curved walls were tried only once, in the work before this.

## Other tools

No manual is on this computer: Rhino 8 is installed, but its help is online, and it was not opened. The published notes in `../repeat/README.md` (AutoCAD Architecture, Revit, Archicad) cover repeating only. Nothing here compares how they build a transom or a flared pier.

## Run it again

`tests/bench/detail01_corner.py` (both attempts), `detail01_section.py` (sections), `detail01_cases.py` (three fronts), `fit_ifc.py` (IFC).

## Tests

Browser tests 159 of 161 (`data/regression.txt`). TF04 and TF05 timed out: they load a real lot from the network, which was blocked. Unit pages 49, 164 and 47, no failures. The app's code is the same as at `da864c6`, so the earlier repeat benchmarks and the replay of old plans were not run again.
