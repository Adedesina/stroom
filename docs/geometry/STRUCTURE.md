# Columns and beams: the contract

Status: built, first version, 23 December 2026. Code: `src/structure.js` (what they are, what holds what, the checks), `src/beammath.js` (the formulas), `src/sections.js` (materials, sizes, strengths), `src/framing.js` (their solids), `src/frametool.js` and `src/studio/frametray.js` (the tool). Tests: `tests-structure.html`, and FR01 to FR13 in `tests/studio/run.py`.

This page takes the place of the Column part of `SHAPES.md`. There was no COLUMNS.md to rename.

## Rules
1. A column is a column, a beam is a beam. Neither is a shape, a block or a wall. A shape named "beam" holds nothing.
2. Nothing is added, made deeper or moved by itself. What Stroom offers is shown as a ghost and made by a tap.
3. No number without a source. Loads and limits are in `src/rules.js`, strengths in `src/sections.js`; each says where it was read and whether that was the source or a copy.
4. Stroom never says "safe", "OK" or "passes". It says a part of a limit ("bending 74%"), and that an engineer has to check it. What it cannot work out it says it cannot.
5. Where it stands wrong (an end in the air, a beam through a door) is geometry: always said. How hard it works, and how low it hangs over a stair or where one walks, is building code: shown on the card of a picked part, and counted as a problem only when Code is on.

## What is saved
```
state.columns[id] = { id, at: [x, y], turn, sec, h?, foot?, bears?: false, out? }
state.beams[id]   = { id, role: 'beam' | 'joist' | 'lintel', a: { at, on? }, b: { at, on? }, over: [a, b], sec,
                      top?, drop?, row?: { w, s }, of?, seat?, use?, wide?, more?, brace?, bears?: false, out? }
sec  = { mat, grade, b, d, n? } wood · { mat: 'steel', grade, name } · { mat: 'concrete', grade, b, d, bars }
out  = { k: 'wrap', t, mat } boards round it · { k: 'drawn', pts, mat } a drawn outline round it
walls[id].bears = true: said to hold weight · false: said not to
```
Places are in cells of 6 in, heights and sizes in inches. `on` is the column, wall or beam that an end follows. `over` is how far it runs on past that. `of` is the opening a lintel stands over.
Edits are the ops `addMember`, `setMember`, `delMember` and `editWall { bears }`; moving, copying, mirroring, hiding, locking and undo are the ones every element has.

## What it knows
- **What holds it.** For each beam, every place it rests: a column under it, a wall under it, another beam under it or beside it (then it hangs there), a lintel. Read afresh from where things are, never stored.
- **What rests on it**, and so what it hands on: joists to a beam, a beam to a column, a column to the column of the level below.
- **A column's top.** Without a typed height it reaches the underside of the lowest beam over it, else the slope of the roof over it, by the wall and out under the eaves, also where that is lower than the ceiling (cut to the slope), else the ceiling. It is worked out anew when the roof changes or goes (test FR14).
- **Following.** Move a column, wall or beam and the ends that are `on` it go along, in the same step. Take it away and the beam stays where it was and says: *Beam 2 has nothing under its left end: what held it was taken away*.
- A lintel goes where its opening goes, takes its width, and is deleted with it.

## By hand (tool Structure, key B)
| To do | How |
|---|---|
| Column | Click. Drag for a row: each one is a column of its own |
| Beam | Click one support, then the other. A line that is nearly square is made square |
| Joists | Drag across the room, then type how far apart, Enter. The row fills the bay |
| Lintel | Click a door or window, or tap the one offered on its card |
| Depth | Knob, typed number, or in 3D pull the arrow under the beam. It stops at sizes that are made |
| Past its support | Pull an end on past what holds it |
| Material, bars, outside, load | The pages of the tray |
| Only for show | Outside, *Only for show*: it holds nothing and is not worked out |

## Materials
Wood: solid, built up of plies, heavy timber, glued laminated, laminated veneer. Steel: wide flange, channel, equal angle, square and rectangular tube: 384 shapes with their table values, `src/steelshapes.js`, written by `tools/make_steel.py`. Concrete: rectangular, with bars below and above and ties.
Only the core carries. Boards or a drawn outline round it change how it looks and nothing else; an outline the core does not fit in is refused.

## Checks
Each gives what there is, what may be, and the one divided by the other. Wood by NDS 2018, steel by AISC 360-16 (allowable strength), concrete by ACI 318-19 (strength, 1.2 dead + 1.6 live, and 1.4 dead).

| | Wood | Steel | Concrete |
|---|---|---|---|
| Bending | F'b with size, repetition and volume factors | F2, F3, F7, F10 | bars pulled below, and above over a support |
| Shear | 2/3 F'v A, a depth away from the support | G2 to G4 | concrete and ties |
| Sag | live: length/360; all: length/240 | the same | with the cracked stiffness (24.2.3.5) |
| Tipping sideways | CL, by the length free between what holds its top | Lp, Lr | not checked: it is wide |
| Crushing where it rests | across the grain | web yields or crumples | 0.65 × 0.85 f'c |
| Column | NDS 3.7 | E3 | short ones only; a slender one is refused in words |

- The live load is laid on every span that makes it worst, one by one. Sag past a support is measured against twice its length.
- **Load**: joists hand theirs on. A beam with no joists carries half way to the next beam or wall at each side, or a strip that is typed. Where nothing is found beside it, no floor is counted and the card says so.
- **Held from tipping** by joists that rest on it or by the floor it carries, unless the drawing says it is not (`brace: 'ends'`; there is no button for that yet, nor for `more`).
- An opening in a wall that holds a beam, joists or a roof, or that was said to hold weight, needs a lintel. It is said, and the least deep one that carries what is counted is offered.
- Solid and built-up wood no deeper than twice its whole width needs nothing to keep it from tipping (NDS 4.4.1, **recalled, to verify**).

## Play
Turn *People and furniture* up from 1. Each part shows its part of the limit, beams sag more, and the first to reach a limit of strength is named, with the load at which it does. The sag is drawn **25 times larger**, and that is said on the screen. "Reaches its limit" is not "breaks": limits hold a margin.

## Drawings
- **Plan**: a column is cut and filled. Beams are above the cut: dashed on both sides. Joists: their middle lines.
- **3D and section**: the real section, run along its length. Angles and wide flanges have square inner corners; the small rounds of rolled steel are left out, under 5 in 100 of the area.
- **Square on to a wall**: beams that come through the wall are drawn; the lintel and the beam ends inside it are dashed.
- **IFC**: IfcBeam (BEAM, JOIST, LINTEL) and IfcColumn, with the profile, material and grade, length, volume and LoadBearing. What is round them is an IfcCovering.

## Worked examples
`tests-structure.html` matches 25 worked examples within 1 in 100: 4 of them read in the published sheet itself (three from the WoodWorks Sizer tutorials, one from a ClearCalcs report; both are printed by engineering programs), and 21 **copied** out of other people's open test code that names the book (AISC Design Examples, NDS and ACI textbooks). A copied one is not proof that the book was read: check them against the books before relying on them. Steel examples print nominal strength; Stroom's allowable is that over 1.67.

## Two examples, made by hand
`tests/bench/structure_examples.py` draws them in Stroom with the pointer and the keyboard; the files are in `examples/`.
- **11, two-storey house**: joists 16 in apart on one long beam over two columns. The beam, three plies of 2×8, is too shallow on purpose: it reaches its limit in bending at 0.60 times the load of people and furniture, before anything else does.
- **12, balcony**: five beams run 4 ft out past the wall and carry the balcony floor with its low wall. The first would reach its limit at 1.29 times. The weight of that low wall is **not counted**.

## Not done
- **Not counted**: the weight of walls that stand on a beam, wind, earthquake, snow, concrete floors heavier than 10 lb a square foot, holes and notches, how long the load lasts, wet wood.
- **Not checked**: hangers and bolts, bearing on the wall itself, footings and the ground, how a whole frame is held upright, vibration, a lintel in a curved wall, slender concrete columns, laminated veneer from a named maker.
- Strengths of timber 5 in and thicker, laminated veneer and the grades of steel and concrete are **recalled, to verify**; sawn wood and glulam were checked against a copy of the tables, not the printed ones.
- Two beams of different depth on one column: the column goes up to the deeper one, and the shallower is said to be above it. Packing or a stepped top is not built.
- A row of columns is not kept as one rule. No tapered, curved or sloped beams, no trusses, no unequal angles, no round drawn outsides.
- IFC has no pockets cut in the walls for beam ends, and no bars as solids.
