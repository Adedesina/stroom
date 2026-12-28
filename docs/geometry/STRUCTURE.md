# Columns and beams: the contract

Status: built, second version, 24 December 2026. Code: `src/structure.js` (what they are, what holds what, the checks), `src/beammath.js` (the formulas), `src/sections.js` (materials, sizes, strengths), `src/framing.js` (their solids), `src/loads.js` (what comes down from above, and the weather), `src/sideways.js` (wind and earthquake), `src/frametool.js` and `src/studio/frametray.js` (the tool). Tests: `tests-structure.html`, and FR01 to FR19 in `tests/studio/run.py`.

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
                      top?, drop?, row?: { w, s }, of?, seat?, use?, wide?, more?: { dead, live }, brace?, bears?: false, out?,
                      hang?: { k: 'rated', lb } | { k: 'bolts', n, d }, tie?: lb }
state.grids[id]   = { id, kind?: 'tri' | 'dia' | 'hex' | 'round', up?, twist?, squash?, at, turn?, flip?, u: [[key, x]...], v: [[key, y]...], bend?, fan?, slant?, col: sec, beam: sec, run: 'none' | 'u' | 'v' | 'both', off?: { id: 1 }, push?: { id: [dx, dy, turn] }, posts?: 'free' | 'none', must?: { id: 1 }, walls?, floors?, curve? }
state.site.loads  = { snow?, wind?, open?: 'B' | 'C' | 'D', quake? }   on the lowest level, for the whole building
sec  = { mat, grade, b, d, n? } wood · { mat: 'steel', grade, name } · { mat: 'concrete', grade, b, d, bars }
out  = { k: 'wrap', t, mat } boards round it · { k: 'drawn', pts, mat } a drawn outline round it
walls[id].bears = true: said to hold weight · false: said not to
  suggested by src/holdfloor.js (Materials and cost, Foundation), never set without a tap. A wall that is said to hold carries the floor over it half way to the next that holds, each side;
  joists lie the shorter way, so a piece of floor belongs to one pair of walls only. Over the top level it is a flat roof's load. Under a slanted roof nothing is added: that comes down by itself
```
Places are in cells of 6 in, heights and sizes in inches. `on` is the column, wall or beam that an end follows. `over` is how far it runs on past that. `of` is the opening a lintel stands over.
Edits are the ops `addMember`, `setMember`, `delMember` and `editWall { bears }`; moving, copying, mirroring, hiding, locking and undo are the ones every element has.

## What it knows
- **What holds it.** For each beam, every place it rests: a column under it, a wall under it, another beam under it or beside it (then it hangs there), a lintel. Read afresh from where things are, never stored.
- **What rests on it**, and so what it hands on: joists to a beam, a beam to a column, a column to the column of the level below.
- **A column's top.** Without a typed height it reaches the underside of the lowest beam over it, else the slope of the roof over it, by the wall and out under the eaves, also where that is lower than the ceiling (cut to the slope), else the ceiling. It is worked out anew when the roof changes or goes (test FR40).
- **Beams that share a column.** Two that run on in one line meet at its middle, and each rests on half of it. One that comes from the side rests on what is left beside the other; with less than 1½ in left it hangs on the other beam. Where the beams have different depths the column carries on up to the shallower one with the part of its section that is free: a stepped top. Nothing stands in anything else.
- **Following.** Move a column, wall or beam and the ends that are `on` it go along, in the same step. Take it away and the beam stays where it was and says: *Beam 2 has nothing under its left end: what held it was taken away*.
- A lintel goes where its opening goes, takes its width, and is deleted with it.

## Grids (`src/colgrid.js`, `src/gridtool.js`)
- **Two sets of lines**, numbered along and lettered across. They can be uneven. The flat grid is fanned and slanted (`x' = x (1 + fan y) + slant y`), then bent round a circle of radius `1 / bend`, then turned. A bent line is a true arc, and lines keep their spacing along the middle.
- **What stands on it is ordinary**: `columns` and `beams` that carry `grid: id`. After every step `settleGrids` puts them where the lines cross, so loads, Simulate, 3D, IFC, undo and forks need nothing of their own.
- **A column stays itself.** Its id is made from the keys of its two lines, so its size stays when lines are added, pulled or taken out.
- **Exceptions belong to the grid**: `off` for what was deleted, `push` for a column out of line. They turn, bend and mirror with it. A beam that is moved by itself leaves the grid, and a copy is never part of one.
- **What cannot be is not taken**: lines or columns under 1 ft apart, a bend or fan at which lines would meet, more than 400 columns, a bend over 300 degrees.
- **Patterns** share the same lines. Triangles and diagonals stand a column at every second crossing, a honeycomb leaves out the middles. In a round grid `u` are spokes in degrees and `v` rings by how far out; its inner rings have every second or fourth spoke, so that columns do not crowd. Where the pattern has no column a beam stops; where one was taken away the first runs on, and those of the other lines stop at it and rest on it.
- **Levels above** (`up`): a level begins its replay with the grids that come up from below (`stateAt`), so its own steps are only what differs there. Nothing is copied or saved twice. Lines and shape are changed on the level the grid was drawn on.
- **Pulled with those near**: each column goes along by `exp(-(distance / 1.8 bays)^2)`, kept in `push`.
- **Size to carry** (`src/gridfit.js`): one size for all beams, then one for all columns, the least that holds by the loads counted on this level.
- **What the beams rest on** (`posts`). Not said: a column at every crossing. `'free'`, the start for a new grid: a crossing on a wall that can hold has no column, the beams rest on the wall (`on: wall id`), and a beam that would lie along such a wall is left out. `'none'`: no columns but those asked for one by one (`must`); the shorter way runs through and the longer one rests on it. Glass, curtain walls, guards, a wall said to carry nothing (`bears: false`) and one lower than 84 in hold nothing. Between two crossings a beam stops at the first or last wall it meets, or at one that is said to hold (`bears: true`). Whether the wall itself is strong enough is said by *The wall under a beam*.
- **Drawn floors and roofs that follow** (`src/gridwalls.js`): `grid.floors` for all, `shape.follow` for one (`false`: it stays). Each corner of the outline and the middle of each side are carried like a wall's; what is cut out or joined goes to the same place. A storey's own floor and flat roof come from its walls, and a roof on walls (`slope.on`) goes with them, so neither is asked.
- **Walls that follow** (`src/gridwalls.js`): off unless `grid.walls` is on, or `wall.follow` names the grid (`false`: this one stays). Nothing about a wall's place on the grid is stored. With each change its ends and its middle are read on the lines as they were and put at the same place between the lines as they are; the middle gives the curve. A wall that stays keeps to its own line and only grows or shrinks to meet those that moved. A line added or taken out, or another pattern, moves no wall. On a level above, each step says which shape the grid below had (`under`), so its walls go on from there.
- **Curved beams** (`bow`: how far the middle stands to the side, in cells; an arc of a circle). `grid.curve` reads it from the line, half way between two columns. One span, held at its two ends, free to bend and kept from rolling over there. `curved()` in `src/beammath.js` solves the bending and twist together along the arc (Vlasov, without warping); the tests check it against the exact answer for an even load, and against the straight beam.
- **What a curved beam may be**: glued wood (the values for load on the edges of its layers, less by how tight it is bent) or a rectangular steel tube. Open steel shapes, concrete and solid wood get no number and say why. Not checked: the joint that holds its ends from rolling over (the twist it has to hold is given), warping, and what the twist does to the column. The twist rules were read in AISC 360-16 H3 (its own Spanish edition) and the Wood Handbook (FPL-GTR-282, 2021). The small reduction for how tight glued wood is bent (NDS 5.3.8) could not be opened and is "recalled, to verify".

## The wall under a beam
`src/underbeam.js`. For every place where a beam, a joist or a lintel rests on a wall: what comes down there (its end, those beside it, what stands on that piece from above, the wall itself) beside what that piece of wall can take. On the card of the wall, on the card of the beam, and under Check as advice (`wallUnder`). A plan says what a wall is made of and how thick it is, not what is inside, so the rest is taken as the usual, low values and each card says which:

| Wall | What is taken | Its limits |
|---|---|---|
| Studs | 1½ in wide, SPF No. 2, one each 16 in; as deep as the wall less a half-inch board at each side. Under a beam one stud (one more for each 16 in it is wide), under a lintel as many as fit under its end | The stud as a post that only bows out of the wall (NDS 3.7.1), and the plate pressed across its grain (3.10.2, 3.10.4) |
| Concrete | 3,000 psi, with the least bars a wall may have | ACI 318-95 14.5.2, with the 0.65 of later editions; 0.85 f'c under the beam; at least 4 in, at most 25 times as high as thick |
| Brick, block, filled block | Bricks of 2,500 psi, blocks of 1,000, filled 1,500, mortar N | IBC 2000 Table 2109.3.2: 140, 70 and 100 psi on the whole face; 330 psi right under the beam; at least 6 in by name, at most 20 (block 18) times as high as thick |

A solid wall holds with as much of its length as the beam is wide and 4 times its thickness more (brick and block: no more than half its height more), less where it ends or has an opening.

- **Studs under a beam** (`beam.studs`: `{ a, b, [wall id] }`, at its first end, its last, and a wall it crosses). They belong to the beam and go along with it. Side by side they each hold as one stud does; the plate over them has less help from the wood beside it (Cb over their whole width). Only as many count as stand right under the beam: its width by 1½ in, rounded up. Drawn in the wall on the plan; not yet in 3D or IFC, which wait for the framing of whole walls.
- **What is offered**, each tried on a copy first and only if it then holds: the fewest studs under the beam (from its own card at every wall at once); the next real thickness of that kind of wall; a post in the line of the wall, the smallest that holds and stays inside it (4× wood in studs, a square steel tube in the others); for a lintel, more wall under its ends. On a crossing of a grid the post is the grid's own column (`must`), so it goes along with it.
- **Not in it**: wind on the wall, a beam that rests near one face of a solid wall (said, not worked out), how the beam is tied to the post or the wall, how the studs under a beam are nailed together, Simulate (a wall that is over its limit does not fall there).
- **Checked against**: the StructurePoint example of a concrete bearing wall (read; it has the 0.65), and a stud worked by hand. No published example for brick and block was found that could be opened: those are only the tabled stress times the area. The masonry figures are of 2000 and of a 2012 draft, the ones that could be opened. **Recalled, to verify**: that boards on both sides keep a stud from bowing along the wall, and that concrete walls keep the rule of 4 thicknesses in later editions.

## By hand (tool Structure, key B)
| To do | How |
|---|---|
| Column | Click. Drag for a row: each one is a column of its own |
| Grid of columns | Drag corner to corner, type how far apart. Pull a line by its number or letter, the diamond to bend, a corner to fan out, the ring to turn, a column to take it out of line |
| Beam | Click one support, then the other. A line that is nearly square is made square |
| Joists | Drag across the room, then type how far apart, Enter. The row fills the bay |
| Lintel | Click a door or window, or tap the one offered on its card |
| Depth | Knob, typed number, or in 3D pull the arrow under the beam. It stops at sizes that are made |
| Past its support | Pull an end on past what holds it |
| Material, bars, outside, load | The pages of the tray. Load also takes weight besides, people besides, and whether its top is held |
| What an end hangs by, what ties it down | The page Ends: a hanger and what its maker says it holds, or bolts and their size |
| Snow, wind, earthquake | The page Place, typed. Nothing is guessed: what is not set is not counted, and the card says so |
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
| Column | NDS 3.7 | E3 | short ones pressed only; slender ones with the bend that grows (6.6.4.4 and 6.6.4.5), up to a slenderness of 100 |
| What it hangs by | bolts: the six ways they give (NDS 12.3.1), their distances, and the wood shearing over them; a hanger: the number typed | bolts sheared, the web borne on and torn | a hanger only |
| Lifting off | what wind pulls up less six tenths of the weight, beside the tie that is typed | the same | the same |

- The live load is laid on every span that makes it worst, one by one. Sag past a support is measured against twice its length.
- **Load**: joists hand theirs on. A beam with no joists carries half way to the next beam or wall at each side, or a strip that is typed. Where nothing is found beside it, no floor is counted and the card says so.
- **Held from tipping** by joists that rest on it or by the floor it carries, unless the drawing says it is not (Size, *Its top*, *Free*).
- An opening in a wall that holds a beam, joists or a roof, or that was said to hold weight, needs a lintel. It is said, and the least deep one that carries what is counted is offered.
- Solid and built-up wood no deeper than twice its whole width needs nothing to keep it from tipping (NDS 4.4.1.2, read).

## What comes down from above
- **Walls.** A wall says what it is made of (Wall tray, *Made of*): studs, studs with a brick face, brick, block, filled block or concrete. It weighs what the table says for that and its thickness (ASCE 7-02 C3-1 and C3-2): studs 11 lb on each square foot of its face, 12 when thicker than 6½ in; a brick face on studs 48; 8 in of brick 79, of block 39, filled 83, of concrete 100. Glass and low walls 8. IFC gets the same material. Doors and windows are not taken off. It goes to the beam, joists or wall right under it, a foot at a time, so a wall across joists is shared by them. What stands on a wall goes down through it, over an opening to its lintel.
- **Roofs.** A roof drawn as a shape rests on its walls: its own weight, and snow or people on it, go half way to each wall and then on down.
- **Snow.** 0.7 of the snow on the ground, and at least that snow up to 20 lb. It counts when it is more than the 20 lb of people on a roof. Five pounds of rain on it where 20 lb or less lies on the ground and the roof is nearly flat.
- **Snow the wind moves.** On a lower roof beside a higher wall it drifts: deepest at the wall, nothing at about four times its height (7.7). On a roof with a ridge each side is counted as the side the wind heaps it on, up to 1.65 times as much (7.6.1), so a wall is right on its own and the two sides together are too much.
- **Wind upwards** on roofs, by the speed typed, the height of the building and the land round it. Harder in a strip along each edge and ridge, and hardest at corners (Figure 6-11), read a foot at a time along a beam under a flat roof.
- **The floor's own weight** is 10 lb a square foot, or what is typed under Load, *Floor weighs*: a concrete floor of 8 in is 100.
- **Wood that stays wet** (Material, *Gets wet*) keeps less of its strength (NDS 2018 Supplement, Tables 4A, 4D and 5A). Veneer wood is refused there.
- Loads are put together as in ASCE 7: weight; with people; with snow or people on the roof; with three quarters of both; and six tenths of the weight with the wind pulling. Wood may carry more for a short time: 1.15 with snow, 1.25 with people on a roof, 1.6 with wind.
- What finds nothing under it is not lost without a word: more than 200 lb with nothing under it is a remark.

## Held against being pushed over
For each level and each way, Stroom counts the length of outer wall that goes from floor to top without an opening, and sets beside it the length it would take in ordinary walls with 7/16 in wood panels nailed every 6 in: 240 lb a foot against an earthquake, 335 against wind. A piece narrower than a third and a half of its height does not count, one narrower than half counts less. The page Place says the worst level and way. With Code on, too little is counted as a problem.
- **Walls to one side.** When the walls that hold it do not stand evenly, the push turns the building. Each piece then takes its share of the push and of the turning, as if the floor over it were stiff, and the hardest worked one sets the length it takes. An earthquake is also taken 5 in 100 of the width off the middle. Walls in one line only hold nothing against turning, and that is said.
- **The ends of walls** are pulled up by the push on them times their height, more on lower levels, less six tenths of half the wall's own weight. The most of it is said; Stroom does not draw the tie.
- Walls of brick, block or concrete are left out of the length and their length is said. They need sums of their own.
- This is a **first look**: whether the floors are stiff enough, and inner walls, are not looked at.

## The ground, and floors that shake
- **Footing.** Type what the ground holds (Ends, with a column picked). A column on the lowest level then says how big a square footing, 1 ft thick, has to be: its load over what is left when the footing's own weight is taken off. The footing's bars and its thickness are not worked out.
- **Shaking.** A beam or joist says how often it would shake with only its floor on it. Under 8 times a second people can feel others walk (ASCE 7-02 CB.1.3). It is said, never counted as a fault.

## Play
Turn *People and furniture* up from 1. Each part shows its part of the limit, beams sag more, and the first to reach a limit of strength is named, with the load at which it does. The sag is drawn **25 times larger**, and that is said on the screen. "Reaches its limit" is not "breaks": limits hold a margin.

## Simulate: what would fall
A button for everybody, also with no beam drawn (key Y; `src/stand.js` finds it, `src/fall.js` puts it in time). It works its way up from the ground:
- **What holds.** Walls that go from floor to top, unless they are of glass, low, or set to hold nothing. Upstairs, only those with a wall, beam or column right under them, or beside it by no more than the floor is deep, 12 in (IRC R502.4, recalled, to verify). Beams and joists that have something under both ends and are within their limits; a row of joists falls when more than half of it has no seat. Columns only through the beams on them.
- **What a floor reaches.** Every square foot of a floor or roof is asked for the shortest clear way across it between two things that hold, along the main walls or across them. Where no joists are drawn, it is taken to be made of 2×12 fir No. 2, 16 in apart. By the sums above they reach their limit at 17 ft 6 in under a floor and 24 ft 10 in under a light roof, less with much snow. That is where they would be overloaded; a floor that feels stiff reaches less. *Floors reach* sets another length for trusses, steel or concrete. A floor may stick out half as far as it reaches.
- **What follows.** A wall, column or piece of furniture on a floor that falls goes with it, and so does what they held. A drawn roof falls when most of the walls it rests on fall or hold nothing.
- **What is offered.** Beams across the middle with columns no more than 12 ft apart, each the least deep size within its limits; a frame a foot inside the edges of a glass box; a larger beam in place of one that gives way, with a column under its middle if no size is enough. Only what then makes at least half of that floor hold is offered. Nothing goes in without a tap.
- **What is drawn.** The sag is larger than it would be, the fall slower. Floors break into pieces 4 ft square. What falls comes to rest on the floor below it.
- **Not in it**: what a falling floor does to the one it lands on, wind and earthquake (see *Held against being pushed over*), openings without a lintel (they are counted and said), whether a wall is strong enough (said on its card and under Check, but it does not make anything fall), flat concrete slabs on columns alone, and shapes that hold something up. A drawn roof is not asked how far it reaches. So nothing falling is no proof, and it says so.

## Drawings
- **Plan**: a column is cut and filled. Beams are above the cut: dashed on both sides. Joists: their middle lines.
- **3D and section**: the real section, run along its length. Angles and wide flanges have square inner corners; the small rounds of rolled steel are left out, under 5 in 100 of the area.
- **Square on to a wall**: beams that come through the wall are drawn; the lintel and the beam ends inside it are dashed.
- **IFC**: IfcBeam (BEAM, JOIST, LINTEL) and IfcColumn, with the profile, material and grade, length, volume and LoadBearing. What is round them is an IfcCovering.

## Worked examples
`tests-structure.html` matches 35 worked examples within 1 in 100: 14 of them read in the published sheet itself (the snow examples 1 and 3, the wall weights and the wind figures of ASCE 7-02, the wet wood tables of NDS 2018, the WoodWorks Sizer tutorials, a ClearCalcs report, NDS 2018 Table 12I for bolts, two StructurePoint columns, ASCE 7-02 Table 6-3), and 21 **copied** out of other people's open test code that names the book (AISC Design Examples, NDS and ACI textbooks). A copied one is not proof that the book was read: check them against the books before relying on them. Steel examples print nominal strength; Stroom's allowable is that over 1.67.

## Two examples, made by hand
`tests/bench/structure_examples.py` draws them in Stroom with the pointer and the keyboard; the files are in `examples/`.
- **11, two-storey house**: joists 16 in apart on one long beam over two columns. The beam, three plies of 2×8, is too shallow on purpose: it reaches its limit in bending at 0.60 times the load of people and furniture, before anything else does.
- **12, balcony**: five beams run 4 ft out past the wall and carry the balcony floor with its low wall, whose weight is counted. The first would reach its limit at 1.31 times. Without that low wall it is 1.29: its weight on the end that sticks out lifts the middle of the beam a little, and the middle is where this one reaches its limit.

## Not done
- **Not counted**: snow that slides off a steep roof onto a lower one, drifts against a building next door, the wind under an eave that sticks out, water on a flat roof, the floor of an attic under a drawn roof, holes and notches.
- **Not checked**: how a plate or angle is fixed to the beam it hangs on, that many bolts in a row do not share evenly, a hanger's number (it is what you type), a wall away from the beams that rest on it (what a column or a wall of the level above puts on it is only counted where a beam rests), a wall pushed sideways by wind or earth, the bars and thickness of a footing, a floor that shakes as a whole, a lintel in a curved wall, a column bent by a load beside its middle, a whole frame.
- **Held against being pushed over** is a first look, see above.
- ASCE 7 was read in its 2002 edition, the one that could be opened. Its snow, wind and earthquake maps are older than today's: type the numbers your town gives. **Newer editions pull harder at the corners of sloped roofs**: 3.0 instead of 2.6 on roofs of 20 to 27 degrees, 2.5 instead of 1.2 on steeper ones, on the smallest parts (FEMA fact sheet on ASCE 7-22, 2022, read). The rest of the new figures could not be read, so the old ones are used throughout, and there Stroom counts too little.
- **Recalled, to verify**: the grades of steel, wood that shears over its bolts (NDS 3.4.3.3), and the steel bolt limits (AISC J3). A bolt in wet wood (0.7) too. Laminated veneer was read in a maker's sheet (Weyerhaeuser TJ-9005, March 2026). The steel institute's own site refuses automatic reading. Sawn wood, timber and glulam were read in the printed tables of NDS 2018. That showed one wrong number: glulam 24F bent over a support holds 1,450 lb a square inch, not 1,850, unless the stronger kind is asked for.
- No curved beams. Walls and joists do not follow its lines. No tapered, curved or sloped beams, no trusses, no unequal angles, no round drawn outsides.
- IFC has no pockets cut in the walls for beam ends, and no bars as solids. A column with a stepped top is written in faces, not as a run of its section.
