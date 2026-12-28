# Stairs that are really made: any line, any width, real parts

The contract for `stairs/sculpted-benchmark` (22 December 2026). Read `CLAUDE.md` (HARD RULE) and `docs/geometry/SHAPES.md` ("No faking") first; they outrank this.
General abilities only. Nothing in `src/` may know about the benchmark, a gallery, a planted bed or a flared foot.

**The person** is an architect, not a programmer. Success: they draw a line where people walk, and a complete, buildable-looking stair stands on it, right the first time.
Then they pull it. One way to do it, few controls. Aim: a tenth of the steps Revit or SketchUp need; the click count of every example is written down.

## 1. The data
Only a stair with `shape: 'runs'` changes. Everything below is optional: a stair without it is planned, drawn, saved and exported **exactly as before** (old files open unchanged, `stairPlan` gives the same numbers).

    runs[k].line = { pts: [[a, b], ...] }     a run that follows a free line: one smooth curve through the points, in the run's own frame (cells; first point [0, 0], +a = the way it sets off, +b = right going up).
                                             Its radius may change all along. The first and last tangent are the way it sets off and arrives. Two points = straight.
    runs[k].wide = [{ t, l, r }, ...]         half-widths left and right of the walking line, inches, at shares t (0..1) of the line, eased smoothly between (no overshoot). Absent: width / 2 all along
    runs[k].deep                              how deep (inches) the landing after it is at least, where the next flight goes back beside it (a U). Elsewhere a landing is as deep as the runs leave it
    build = {                                 how it is made. Absent = as before
      hold: 'slab' | 'strings',               one waist slab, or a stringer at each side with open air (or a flat lining) between
      under: 'smooth' | 'stepped', waist,     the underside of a slab, and its thickness square to the slope (inches)
      finish: { mat, tread, riser, nose, round, gap? } | null     thickness of tread and riser, how far the nosing stands out, radius of its front edge; laid over the structure. riser 0 = open risers (strings only)
      side: { l, r }  each null | { thick, up, mat, cap: 'round' | 'flat' | 'soft', end: 'round' | 'soft' | 'square', endUp?, thickEnd?, past, on?, groove?, back? }     a solid side wall (the last four: section 10): thickness, height above the nosing line,
                                              its top edge, its ends in plan, how high it is where it ends at the foot, how far it runs past the first riser
      rail: { l, r }  each null | { prof: { k: 'round' | 'oval' | 'flat' | 'drawn', w, h, pts? }, up, off, end: 'down' | 'wall' | 'straight', hold: 'brackets' | 'posts' | 'top', every, mat }     off = clear of the face it hangs on
      light: { l, r, w, warm } | null         a strip in a recess under the nosings or along the foot of a side wall, hidden from the eye of somebody on the stair
      foot, head                              how it meets the floor and the slab above (section 4)
    }

The riser count always comes from the storey height. A run with a `line` keeps the line that was drawn and shares it out: going = its length at the walking line / treads. The plan gives each run its own `T`. Typing a tread stretches the line about its start.
All values are refused only where nothing can be built, **with the reason in plain words** (`say`); code rules are advice, off by default (CLAUDE.md, Geometry vs code).
Mirror, turn, move, copy, split over levels, save, undo and branch must carry the new fields. `setStair` replaces a field whole.

## 2. The files
New: `src/stairline.js` (the line, the widths, the map from (along, across) to plan; pure), `src/stairparts.js` (the solids; pure), `src/stairclash.js` (the check; pure, written apart from the solids),
`src/staircheck.js` (what a stair has to be to be climbed; pure), `src/stairflow.js` (a landing that goes on with a free line; pure), `src/stairfix.js` (landings put in, moved and taken out, and what puts a stair right by the code; pure), `src/stairslide.js` (a landing that goes over from one run into the next; pure), `src/stairbend.js` (is there a line from here to there that nowhere bends more than it may; pure), `src/stairwalls.js` (walls that end under a stair), `src/inside.js` (the eye inside the building), `src/stairdraw.js` (plan lines cut from the solids), `src/stairpull.js` (drawing and pulling by pointer), `src/studio/stairdetail.js` (the detail view), `src/studio/stairmake.js` (the tray page).
Stairs' own: `src/stairs.js`, the stair tray and stair card. Edits to `app, view3d, render, elevation, built, ifc, model, studio.js, card.js, trays.js` are **a few lines that call the new files**.
Never touch `slope, follow, carve, solids, shapes, shapetool, shapetray` (another session works there).

## 3. The one source: `partsOfStair(pl, ctx)`
`-> { parts: [{ id, part, group, name, mat, v, t, smooth?, run?, i?, meets: [ids] }], say?, notes: [] }`, kept per plan. `v` = plan cells x, y and z inches above the stair's floor, like `stairMesh`. Lazily made; under 100 ms for a stair of 20 risers so that pulling stays live (a coarser draft while the pointer is down is allowed, the exact one on release).
- `group`: `structure | finish | rail | light`. `part`: `waist, stringer, landing, tread, riser, sidewall, cap, handrail, bracket, post, glass, lightstrip, footing, slabedge`.
- `ctx`: the slab above (thickness, opening rings), its guard edge, walls near by. The plan still works without it.
- `meets` lists the ids a part is **meant** to touch or be let into. A bracket enters a side wall, a stringer houses a tread: such a joint is cut so the solids touch and do not overlap (what is let in is cut out of its host). So `meets` never excuses an overlap.
- Every part closed, outward, no zero-area triangles, no self-crossing. Smooth surfaces are finely enough divided that a 1/8 in chord error is never passed, with shared normals in 3D, so a curved side reads as one skin with no facets. Adjacent parts share the same division, so no slivers or gaps.
- A surface of a sculpted side is one skin from floor to top. The underside twists smoothly along the climb, runs into the floor at the foot and into the slab at the head with no step.
- Landings between runs, runs that carry on, U and L turns, tight spirals (inside radius down to a 2 in pole) all work with `build`.
Everything else reads this: plan (cut at 48 in), section, elevation, axonometric, 3D, detail view, IFC, quantities.

## 4. Meeting floor and slab
The first riser stands on the floor; the waist ends on the floor in a flat bearing. The top riser's finish comes level with the finished floor above, against the slab's edge, with a drawn joint. The well in the slab above follows the stair's whole outside (side walls and their clearance) and joins a round or free opening already there. A stair that comes up over its own foot (a spiral that goes round once or more) opens the floor only where a person below has less than 80 in under it: the rest stays, to step off on.
The top end of a side wall runs level into the guard of the floor above when one is in reach, else ends as `end` says. Loads, fixings, bolts, reinforcement: shown nowhere as designed; the detail view and IFC say **"engineer to check"**.

## 5. The check: `clashesOf(parts, ctx) -> { clashes, open, flicker, head, ok }`
Written from this page alone, never by reading how the parts are made.
- `clashes`: any two parts, or a part and the slab above, its opening's edge, a guard, a wall or a floor, sharing more than 0.02 cu in **and** more than 1/64 in deep. Exact solid intersection (`csg.js`), boxes first.
- `open`: a part that is not closed, is inside out, crosses itself, or has no volume. `flicker`: two faces of different parts in one plane, looking the same way, overlapping (1/64 in), that can be seen.
- `head`: the least clear height above the nosing line, square up from every place a person walks, to anything above (slab, the stair's own next turn): value, place, and whether it is under 80 in.
- What a stair is asked against: the slab above and its opening, the walls and guards of the floor above, and **every shape drawn** on its own level and on the one above (a solid, a planter, a beam). A floor that is laid up to the stair, and what a hollow holds, give way by themselves and are not asked. The stairs of **every level** are checked, whichever level is on screen; what is wrong on another level is said with the name of that level, and a tap goes there.
- Red in the app as **geometry** when a part passes through another (`kindOf`), in plain words, and shown where. Headroom is geometry only when somebody of 5 ft 8 in cannot pass; the code number is advice.
- Run on the benchmark, the examples, and 1,000 random stairs (seeded, repeatable; the seeds and what they cover are written down). A random stair that cannot be built must be **refused with a reason**, and the share refused is reported; refusing is not a way to pass.

### Can it be climbed: `stairSense(pl, walled)`
`src/staircheck.js`, asked by `analyze.js`. Measured on the line and the widths as drawn, at every tread, not on the numbers typed in.
- **Geometry, always said:** a stair that comes out over its own steps, where the opening leaves no floor to step off on.
- **Code, only when the code checks are on** (`rules.js` has each number and its source): the narrow end of a turning tread and its depth 12 in in; the narrowest width; the shallowest run; treads that change by more than 3/8 in within one climb; no handrail; a handrail outside 34 to 38 in; a side open where the drop is over 30 in and no wall, guard or shape stands along it; more than 4 in open under a handrail, between posts, or between treads without risers. A stair of one run round a pole has the numbers for spiral stairs (`stairSpiral`): 7 1/2 in deep 12 in in (6 3/4 in houses and flats), risers up to 9 1/2 in, 26 in wide. They are recalled, to verify: the code's own site did not let us read it. Its lower headroom, 78 in, is not used: every stair keeps 80 in.
- **A rule of thumb,** labelled so: two risers and a tread come to 22 to 27 1/2 in.
- Walls lower than the stair above them stand under it, not in it. So does a wall that is told to end under it (section 5a). Two stairs over one place count as overlapping only where they do meet in height; where one passes less than 80 in over the other, the headroom is told.
- Posts asked for closer than a tread is deep are balusters: alike on every tread, evenly round a landing, each whole on one step.
- `tests/bench/stairs_audit.mjs` measures the made solids: every part held down to the floor, every step one riser, landings on their height, slab as thick as asked.

## 5a. Walls that end under a stair
A wall with `under: true` ends 1/2 in under whatever stair of its level passes over it, as a wall under a roof rises to the roof. Nothing else is stored: what is left of the wall is worked out from the stair as it stands, so it is whole again when the stair moves away (`src/stairwalls.js`).
- All the room from the stair's underside upwards is one solid: under smooth and stepped undersides, landings, strings, side walls, poles, and a handrail that hangs out over the edge. `carve.js` takes it out of those walls only, like any cut, so plan, 3D, section, elevation and IFC have the same wall. In IFC the wall goes as what is left of it.
- **A drawing without that word is not touched.** A wall in a stair stays as drawn and is reported ("A wall stands in the stair"). The stair's card then offers "End the wall under the stair" for each such wall that has at least a foot of room under the stair somewhere (never for one that only meets its lowest steps). The wall's card says "to the slab, or a stair" for its height; typing any height without "a stair" makes it a plain wall again.
- What such a wall does beside the stair is as before: one that stands before the foot is still in the way there.

## 5b. A stair between walls, and what is under it (27 December 2026)

`src/stairseat.js`. Walls have a thickness, so their faces seldom lie on the 6 in grid. A stair drawn beside a wall used to stand a few inches in it, or leave a gap.
- Drawn run by run within 6 in of a wall that runs along it (`stairSeat` in `src/rules.js`), a stair stands against that wall. Between two it takes the room there is, and its width follows. Alt puts it just where it is drawn. Its steps never change.
- A stair that was there before its walls is offered its place on its card: "Fit it between the walls" or "Stand it against the wall". It is only offered where the stair stands better there.
- Every way to stand it is tried, and the one that leaves least of it in a wall is kept, so it never stands worse than before.
- **Each flight its own width (2026-12-28).** A flight with a wall on both sides goes from face to face of those two, so the passage after a turn may be wider or narrower than the one before it. The data is `runs[k].wide` with one entry: `[{ t: 0, l, r }]`, half the width each side, in inches; `width` is that of the longest flight. The landing at a square turn is as wide as the flight that arrives and as deep as the one that leaves. Railings, underside and IFC follow each flight. On the card: Run 1 width, Run 2 width; a flight grows away from the one before it, and what comes after moves along.
- **The hall says its width (2026-12-28).** `src/hallwidth.js`. While a wall is drawn, moved or pulled by its end, the room between its face and the face of the wall alongside is shown when it is 8 ft or less (`hallRead` in rules.js, a choice of ours), and round a corner how much wider or narrower the hall is than before it. It only tells: nothing is checked or moved. Straight walls only.
- **Limits.** Two flights side by side keep one width between them when they are fitted. Bent stairs, and flights that open out, are left where they are drawn.

`goesUnder` in `src/stairwalls.js`: only a wall whose whole thickness lies under the stair somewhere is cut. A wall beside it never is, and an outer wall is never offered to be ended.

`src/understair.js` is the one source for how high it is under a stair. What reads it: furniture and closets (they may stand where they fit), doors and windows, the swing of a door, headroom, the size of a room, its label ("3'-1" to 8'-1" high") and its card. A stair made of blocks stands on the floor, so nothing is under it.

`src/overlap.js`: the clipping library now and then gives a large answer where two edges only touch (up to 140 squares, about 1 case in 200 with edges in many pieces). What a stair and a wall share is therefore held against a sum of our own.

Tests: SR138 to SR141 by pointer, S13 in `tests-stairs.html` (240 random stairs at any angle, 1000 random overlaps).

## 6. The tool (one way)
Stairs, then on the plan: **click along where people walk, double-click or Enter at the top.** Two clicks = a straight stair. More = one smooth line through them. It stands at once, whole, with the look last used. No choosing of kind first.
- Pull: a dot on the line bends it; a dot at either edge widens it there; the foot and the top move. A dot can be added by pulling the line and taken away by a double-click. Live, snapped, number shown while pulling, a typed number sets it. Undo is one step per pull. In plan and in 3D (side height, underside depth, rail height).
- Landings: the way runs are drawn today keeps working (start, end, next start). A U with a landing is that.
- **A landing anywhere, also in a free line**: "Put in a landing" on the card. It stands in the middle of the longest climb. Its square slides it along the stair, the dot at its end makes it deeper, a double-click takes it out. In a free line the foot and the top stay where they are and the treads share what is left; in straight runs the treads keep their depth and what follows moves on. The line stays one line: its dots pull on both sides of the landing, and there are no more of them than it takes to hold it. The bend a landing takes on the inside of a turn goes along with it, so the steps stay deep enough by the code wherever there is a way; typing a depth or the risers of a flight does the same. The square goes to every riser of the climb the landing lies in, over from one run into the next where they carry on into each other. It stops only where nothing can be built, and says why beside the pointer; where the steps can only get narrower than the code asks it goes on and says that. Before it lets them, a landing that was deeper than the code asks comes down to that depth, never below it. A depth that is typed is kept. Under such a landing the slab keeps the slope of the steps up to where it is level. Data: `runs[k].flow` on the run after such a landing; the landing goes on with the line instead of turning at a corner (`src/stairflow.js`).
- **Fix**: with the code checks on, each fault on the card that Stroom can put right has a small Fix beside it, and one "Fix all" under them. Pointing shows what it would do, a tap does it, one step in the history. A fix is offered only if the fault is gone afterwards and no other comes with it (`src/stairfix.js`, worked out in `stairwork.js` beside the drawing). It knows the walls of the room: a narrow stair against a wall is made wider away from it. It knows the walls and guards of the level above too. What it can do: a handrail, more and lower risers, a landing, treads of the right depth, a wider stair, and in a spiral a thicker pole, fewer and higher risers, more or less turn, or two of these together. What it cannot: what stands round the stair.
- The tray's **Make** page: four looks in plain words, each only a set of the values above (all still editable): Sculpted, On strings, Slab, As before. Then few values, those used most; the rest on the card or by clicking the part itself in the detail view.
- Follow the Studio's look exactly (glass, monochrome, no emoji, short labels, existing tray, knob and card parts).

### Standing inside
A tile of the 3D view, `src/inside.js`: a perspective camera at the eyes of somebody of 5 ft 8 in (64 in), the lens 75 degrees wide, both to be turned. Every step is measured on the solids that are drawn, so stairs are climbed riser by riser; a wall, a ceiling lower than the head and an edge without a guard stop you. First place: a few paces before the foot of the stair, facing it.

## 7. The detail view
Opened from the stair card. The stair's own section, cut through the **real parts** along the walking line (unrolled where it is curved) and across it at any step, with a round "magnifier" for: nosing, foot, head, handrail and bracket, side wall cap, underside, light. Filters: **Structure, Finish, Rail, Light, Sizes**. Point at a part: its name, material and sizes; click it: change them there.
Sizes are measured from the solids, never written by hand. It can be saved as an SVG or PNG from the app. The words "engineer to check" stand on it.

## 8. IFC
From the same parts. IfcStair > IfcStairFlight (structure and finish aggregated), IfcSlab LANDING, IfcMember STRINGER, IfcRailing with its handrail, IfcWall or IfcRailing for a solid side (say which and why), IfcLightFixture, materials by part, riser and tread counts and sizes, quantities. Checked by IfcOpenShell without any Stroom code: valid, every solid closed, volumes equal to the app's within 0.1 %.

## 9. Tests
Kernel: `tests-stairs.html` (same style as `tests-shapes.html`). In the app: `tests/studio/run.py`, ids `SR01...`, by real pointer and keys. No test is weakened, skipped or loosened. `__rg.commit` only sets up a room, never the stair under test where the test is about drawing.

## 10. The look aimed at (sizes are test choices)
**The photo is `images/2.webp` of the session's image folder. An earlier one, `1.webp`, was sent by mistake: do not aim at it, wherever a prompt still names it.** Neither goes into the repo.
A sweeping stair of white marble that turns up round a planted bed, to a gallery with a free, round opening above.
- **Two thick, smooth, white side walls**, one skin each, rising with the steps at about guard height, each with its own height, thickness and end. The underside is one broad smooth ribbon with them.
- **The inner wall runs on past the first riser.** It comes down with the steps in one line with no corner, eases level, and sweeps on along a line of its own round the bed as a low wall standing on the floor. General ability:
  `build.side.l|r.on = { pts: [[a, b], ...], up }` : a free smooth line in the stair's frame, that leaves the wall's foot along its tangent, `up` = its height above the floor at the far end (eased from the height it leaves with). It can be drawn and pulled by its dots like any line; it may also close on itself. `past` stays the short way to say "a little further".
- **The outer wall** comes down in a long curve and stops just past the first riser in a softly rounded end standing on the floor, widening a little towards it (`thick` may differ at the foot: `thickEnd`).
- **A fine groove runs along the top edge** of the inner wall, near its inner corner, a dark shadow line that never breaks: `side.x.groove: { w, d, at }` (width, depth, distance from the inner face), let into the wall. It can carry the light strip or the slim metal rail. The inside face of the inner wall, towards the bed, may have a finish of its own (satin metal in the photo): `side.x.back: { mat, thick }`, a lining.
- **Marble treads and risers.** The tread stands a little out over a set-back shadow gap at the top of the riser (`finish.gap: { h, d }`), which can hold the hidden light strip. The steps widen towards the floor (flared foot).
- **A flat marble apron** on the floor sweeps round the foot of the stair and the low wall. That is a floor shape drawn with the Shape tool (`as: 'floor'`), not a part of the stair. The bed is a real planter drawn with the Shape tool. The soil is what the hollow of the bed holds (`fill`), and the tree is a grown one (docs/geometry/SHAPES.md, 24 December). The floor is one outline drawn right over the foot of the stair: it is laid up to it (`fit`).
- The opening above is a free curve with a deep, smooth edge, drawn as a real opening in the floor. The soft roll of its edge is one number on the room that is open to below (`soft`, `src/softedge.js`).
The first photo stays useful for one thing only: a thin handrail on brackets, which section 1 covers anyway.

### Seen in the first test views (23 December 2026), to put right. Strike a line out only when a picture shows it is right
1. ~~The steps hardly widen at the foot. In the photo they open out much more, one after the other. The look "Sculpted" must give a clear flare by itself.~~ Right in 01-benchmark-3d.
2. ~~The outer wall ends in a plain round stub. It should come down in a longer curve and swell softly towards the floor (`thickEnd`, `endUp`, `past`).~~ Right in 01-benchmark-3d: it swells and stands wide on the floor; its end is still blunter than in the photo.
3. ~~The inner wall ends at the head in an odd upright post that sticks out past the wall. It must run level into the guard above, or end as the wall itself ends.~~ Right in 01-benchmark-3d-above.
4. ~~A faint dotted line across the underside: a seam or a crack between two parts. Find the cause.~~ Right in 01-benchmark-3d-below.
5. ~~The lower end of the handrail on the U stair is clumsy: a turned-down end is one clean bend of steady thickness that finishes in the wall or square.~~ Right in 04-half-turn-3d-above.
6. ~~In the U, the side walls swell and pinch where they turn at the landing: one thickness, one clean turn.~~ Right in 04-half-turn-plan: one thickness, a clean corner; its top still rises in a bend beside the landing.

## 11. On paper, by finger, and how fast
- **On paper** (`src/paper.js`): **Print** gives the plan on a white sheet at a true scale, with its size in the file and a scale bar. The browser's own Print gives that sheet too, not the screen. SR90 to SR92 measure it.
- **By finger** (`src/finger.js`): Stroom opens on a tablet and a phone. What a mouse does with a double-click, a right-click, Shift or a key has one way by finger: a tap puts down where the finger is lifted, **Done** or **Cancel** stands over the tray while something is drawn, Undo takes the last point back, two taps take a dot or a landing out, and a finger held still picks one thing more or shows a button's name. SR93 to SR96. Tried with touches sent to Chromium, not on a real tablet.
- **How fast**: the wall solver keeps the cuts it has made (`kept` in `src/walls.js`), a tap that only picks works nothing out again, and the shadow in 3D is drawn again only when it changed (`src/shadowkept.js`). SR98, SR99.

## Results of the last full run

- Random stairs, seeds 1 to 1360: 1,027 built, 333 refused with a reason (24.5 %), none threw. Of those built: no clash, no open solid, no two faces in one plane.
- Headroom of those built, which is measured and reported, not a reason to refuse: 722 have nothing overhead, 10 have 80 in or more, 171 have less, 124 would stop a person of 5 ft 8 in.
- A landing made deeper in a stair that turns back beside itself (48, 60 and 96 in; walls, bare, strings; either side; flights level or 6 in out of line): 36 of 36 sound. Random stairs do not cover this yet. Measured before the last round, not again.
- A landing put into random stairs, slid, taken out again, and everything the code speaks against fixed (`tests/bench/stairs_fix.mjs 1 200`): 153 stairs, 138 landings put in and taken out, 137 slid. Every one that came out is sound, and no foot or top moved that was to stay. Of 742 single faults 553 have a fix of their own. One landing has nowhere to go: it lies between two climbs of two risers, the least there can be (seed 159). One is asked to go where the stair would run into itself, and says so (195). One goes, with steps narrower than the code asks (186).
- A landing slid to every riser of its climb, in every random stair (929 stairs, 14,281 places): foot and top never move, no line has more than 12 dots.
  - In 14 places it cannot be built and says why: the stair would run into itself, or a side wall come down to nothing at its foot (seeds 195, 260, 490, 577, 667, 720, 767, 971, 1209). A search of 104 to 351 lines for each finds none, but for one (767, riser 5).
  - In 44 places the steps come out up to 2 1/2 in narrower than the code asks, and it says so (seeds 42, 186, 667, 678, 715, 1039, 1098). A search of 13 to 26 lines for each finds none that is wide enough.
  - Taken out again, the line that is left has steps as wide as the code asks in all of them. In 2 (seeds 379, 1290) the stair without its landing would run into itself; it is not taken out, and says so.
  - At these places it takes one to eight seconds to find that out, on a slow machine, once for each riser. It is worked out while one pulls.
- Spirals made too shallow (`stairSpiral`): of 57 random ones 43 have the fault, and each has a fix; 21 come out in the wrong place, and 20 have one.
- Walls under stairs, one along and one across under each of 523 random stairs: every one ends in a closed solid. In one (seed 99) a handrail bends into the wall top by 0.13 cubic inches.
- The four examples, and 01 put right by the code: no clash, no open solid, no flicker. Each opens again the same, and its IFC file is valid.
- A soft end on the side walls of random stairs, seeds 1 to 500: every wall still one closed solid, and no clash that the round end does not have (289 stairs with side walls in seeds 32 to 500).
- Old app tests: 204 of 204 pass, on the finished code. Fifteen of them load live lots: C01 to C11, M01, M02, TF04 and TF05 need the parcel maps of Cook County, Franklin County and Harris County, the Census address finder and OpenStreetMap. TF05 uses the lot that TF04 has opened, so the two run one after the other; shared out between two runs, it clicks on another lot and fails.
- Studio tests: 238 of 239 pass, among them all 102 new ones (SR).
  - SH17 is left: it asks for a 3D edit in 100 ms, and on a machine without a graphics card one takes about 500, where it took 2,700 to 3,900. Most of that is painting. Five others that failed before the stairs are repaired in the app: SP67, SH61, X02, TF03 and EL28.
  - The tests were run side by side on a slow machine, so the browser was given longer to answer; no check was altered. CT01 counts one piece of furniture more than before, the Japanese maple.
- Kernel pages: stairs 106 checks, shapes 184, walls 164, site 47, and the first page: none fails. The speed checks have to run alone: beside other tests the one with twenty waved floors took 105 and 141 ms (its limit is 100), alone 78.
- SR34 and SR35 need `pytest` in the IfcOpenShell environment (see `tests/ifc/README.md`).
