# Where shareable rule packs would attach to Stroom

Date: 2026-12-23. Code read at commit 0a1a819. Nothing in the repository was changed except this file.

**How to read this file**
- "Source" here means a file and line in `/home/user/stroom`, or a measurement made for this note.
- **[read]** = seen in the code, not run. **[run]** = confirmed by running Stroom's own code. **[inference]** = my judgement.
- A **pack** is one architect's shared set of rules and layouts. The word does not exist in Stroom today.
- Sizes in lines are my estimates. They are based on a throwaway prototype that was run against the real engine and is not part of the repository.

## Attachment map (required output 1)

### Takeaway
Most of the plumbing already exists: tags on rooms, one-tap ghosts for a batch of changes, and check records that say which rule they come from. Four things are missing: checks that read their rule from data, facts about walls and homes, a place to keep a pack, and a layout solver that measures from wall faces.

### Cited Findings

| Layer | Need | Exists today | Gap | Smallest change |
|---|---|---|---|---|
| Requirements | A list of rules | `src/rules.js:8-82`, 65 entries with `value` or `hard/soft`, `text`, `source`, `status` | One fixed list for everybody. No rule set, author or version | Keep `rules.js` as it is. Add packs as plain data beside it |
| Requirements | Rules that say what they test | Furniture clearances already do: each zone in `src/catalog.js:8-42` names a rule id, and one loop checks them all (`src/analyze.js:464`) | Room rules are hand-written `if` lines (`src/analyze.js:521-532`, `535-549`) | One small function that compares a named fact with a number |
| Requirements | Pack rules stay opt-in advice | `kindOf` (`src/rules.js:91`) turns any rule id it does not know into `code`, which is off by default (`src/analyze.js:816-817`) | None. It already works in our favour | None |
| Requirements | Rule by number of people | `setRoom` stores any field (`src/model.js:245-249`) | Three things block it, see "Room tags" | About 40 lines, experiment 2 |
| Requirements | Show pack, author, source | Checks list prints `RULES[c.rule].source` and `status` (`src/app.js:1937`) | A pack rule is not in `RULES`, so its source would be blank | Read `c.source` first, then `RULES` |
| Layouts | Offer several pieces at once | A ghost can hold any op, a batch included: `previewOp` (`src/app.js:604`), `ghost(g)` "Try: ..." button (`src/studio/card.js:83`), `after(op)` (`src/app.js:2439`) | Nothing generates the batches. The search tries one wall, piece or door at a time (`src/suggest.js:79-106`) | A generator and a room-by-itself score, experiment 5 |
| Layouts | Mirror, move, copy | `xform` (`src/model.js:143-178`), `mirrorOp`, `duplicateOp`, `copyOf`, `pasteOp` (`src/edit.js:78-128`) | A copy leaves room tags, groups, stairs and rows behind | Add tags to the clipboard |
| Layouts | Stretch to fit | Rows of openings re-solve when the wall changes (`src/rows.js:29`, `65`), with refusals in plain words | Only along one wall, only for openings | Same idea for pieces along a wall |
| Layouts | Know a piece fits between the walls | `wallInside` (`src/analyze.js:272`) | **It treats walls as having no thickness.** See "Limits" | Test against real wall faces first |
| Placement | Corner, facade length, neighbours | Flood fill knows the room of every cell (`roomOf`, `src/analyze.js:224`) | Nothing records what is on the two sides of a wall | One pass along each wall, 0.3 to 0.7 ms measured, experiment 3 |
| Placement | Which rooms make one home | Door graph `adj` (`src/analyze.js:366-407`) | Not returned to anyone; only `doorCount` is | Return it; walk it and stop at shared circulation |
| Placement | Spread homes round a perimeter | `side(m)` in `tests/bench/tower_apartments.js:33-39` draws half a floor and mirrors it | Fixed coordinates for that one tower. Only wall ends that meet the facade adapt | Experiment 6 |
| All | Keep a pack with a project | Project JSON (`src/history.js:8-11`), export and open (`src/app.js:2395`, `2411`) | No slot for a pack; `cloneState` drops unknown state (`src/model.js:260-262`) [run] | Content once on the project, a pinned reference in an op, experiment 4 |

### Inferences
- [inference] The three layers do not cost the same. Requirements are cheap because the facts mostly exist. Layouts are middling. Placement is the expensive one: it needs facts, homes and a solver.

### Gaps
- Whether other architects would write rules in this shape was not tested. That is for the authoring research.

## Rules: which checks could be data

### Takeaway
There are 58 places in `analyze.js` that raise a check. **19 could be data today, 13 could be data once the engine publishes one more fact, and 26 must stay code.** The 26 are exactly the "geometry that cannot exist" kind.

### Cited Findings
- 58 `add({` sites in `src/analyze.js`, counted by search, sorted by hand. By kind: 26 geometry, 5 design notes, 27 code. 52 different rule ids are raised.
- 13 of the 65 rules never raise a check of their own: `bedHead`, `stackReach`, `windowSill`, `windowHead`, `eyeInBed`, `glareCone`, `floorToFloor`, `slabDepth`, `doorTall`, `stairSize`, `doorGraze`, `stairRiser`, `stairTreadDefault`. They are defaults or inputs.
- Status of the 65 entries: 39 "recalled, to verify", 12 physical, 7 design rule, 3 assumed, 2 occupant rule, 1 property line, **1 verified** (`stairRiserAll`). [run]
- Engine modules that read `RULES`: `analyze.js`, `catalog.js` (5, 67), `levels.js` (22-27, defaults), `stairs.js` (15-244), `lifts.js` (10-21). Screens that show it: `app.js`, `studio/card.js`, `studio/trays.js`.

**Classification (required output 2)**. Numbers are lines in `src/analyze.js`.

| Group | Count | Checks |
|---|---|---|
| **A. Data as they are** | **19** | Furniture clearances 464 (already data) · bedroom window 524 · bedroom area 525 · least width 529 · living window 530 · daylight depth 548 · guard height 438 · turning circle 710 · lift car 757 · lift door 758 · stair width 763 · winders 767, 768 · rail height 770 · guard gap 771 · tread 772 · riser 773 · flight rise 774 · headroom 779 |
| **B. Needs one new fact, then data** | **13** | Reach on foot 509 · toilet in view 581 · glare on waking 670 · morning sun 672 · walk to the bath 694 · wheelchair reach 705 · lift landing 755 · stretcher 759 · stair foot, top and arrival landings 776, 781, 799 · stair reachable 804 · overhang 810 |
| **C. Must stay code** | **26** | Overlaps, pieces in walls, door swings, openings that clash or leave the wall, lot line, stairs that do not meet a floor: 283, 284, 285, 300, 400, 404, 412, 416, 419, 428 (two), 429, 436, 437, 449, 741, 753, 754, 775, 778, 780, 783, 788, 789, 795, 798 |

**Parity trial [run].** The five room rules (window, area, least width, living window, daylight) were rewritten as data and run by a small function. On **10 of 10 plans** it raised the same checks, at the same level, as Stroom's own code. The plans: the sample two-bed twice (test shell and open site), four altered samples, three tower floors, and one tower floor with its windows removed. Every one of the five rules fired at least once. Cost: 0.01 to 0.37 ms per run.

Things in the current checks that would get in the way:
- Check keys use the room's **name** (`room:${rm.name}:...`, line 524). Two rooms with one name share a key [run]. The tower floor has two "Bath 1".
- Messages have numbers typed in: "(needs 70)" at 525 and "7 ft" at 529. A pack that says 80 would still print 70.
- `cellsFor` rounds clearances **up** to 6 inches (`src/rules.js:95`): 21 becomes 24, 5 becomes 6 [run]. A pack that asks for 21 in is tested at 24 in.
- The text of `roomArea` says "Habitable room" but the check only runs for bedrooms (521-526).

### Inferences
- [inference] Group C should never be open to packs. A pack must not be able to switch off "this piece is inside a wall".
- [inference] A fixed list of named facts, each with one comparison, covers all 19 in group A. No formula language is needed for a first version. That also suits the site's security policy, which blocks `eval`.

### Gaps
- Groups A and B were sorted by reading. Only the five room rules were proven by running them as data.

## Facts: what a rule could read

### Takeaway
A rule could already read area, use, windows, daylight, doors and furniture for each room. People and fixtures per person are a small step. Corner, facade length, shared walls and homes are missing, but all four were worked out in a trial in under 1 ms a floor.

### Cited Findings
**Published per room today** (`src/analyze.js:224-407`, `521-549`, `698-732`): `area`, `cells`, `minI..maxJ`, `windowCells`, `furn` (with `def.tag` and zone states), `tag`, `name`, `given`, `said`, `people`, `out`, `open`, `habitable`, `label`, `doorCount`, `daylightDepth`, `onStack`, `turn` (only with the wheelchair switch on).

**Published per plan** (`src/analyze.js:820-832`): `roomOf`, `doors`, `wins`, `furn`, `entryRoom`, `front`, walking maps, `rays`, `bathPath`, `geo`, `stairs`, `metrics`, `sunOn`, `sunRooms`.

| Fact asked about | Today | What it takes |
|---|---|---|
| Number of people | Only area divided by load (`src/spaces.js:25`, `src/analyze.js:334`). Bath has no load, so it is empty | Read the tag first |
| Fixtures per person | Countable: `room.furn` with tags `toilet`, `vanity`, `shower`, `tub` | Divide by people. Say "unknown" when people is unknown |
| Wet wall shared with the core | Missing. `onStack` exists but only reads `shell.stacks` (722), and a real site has none (`src/model.js:18`). So on a real site **every wet room counts as a new riser** | Wall sides plus a tag such as Shaft |
| Corner room | Missing | Direction of the room's outside walls |
| Facade length | Missing | Wall sides |
| Which home a room is in | Missing | Door graph, stopping at corridors, stair halls and shafts |
| Entry door of a home | Only the building's front door (`front`, `entryRoom`) | The door between a home and shared space |

**Trial of the missing facts [run].**
- Facade length, corner and shared walls: 0.3 ms on the sample, 0.7 ms and 0.5 ms on two tower floors. Homes: 0.3 to 0.6 ms.
- On the tower's two-home floor it found **two homes**, each with one door from the Landing and one to the Balcony. On the one-home floor it found one.
- It showed a real difference the drawing hides: one home's Bath 2 backs onto the **Risers** for 5 ft, its mirror twin backs onto **Lift 1**. The two halves look the same, but only one has plumbing behind it.

**Area is measured to the middle of the walls, not the inside [run].**

| Room | Area Stroom shows | Area between wall faces |
|---|---|---|
| Sample Bedroom 1 | 150 sf | 139.5 sf |
| Sample Bath | 50 sf | 44.2 sf |
| Tower Bath 1 | 42 sf | 36.1 sf |
| Tower Laundry | 16.3 sf | 12.7 sf |

The room card says the opposite: "Counted on the area inside the walls" (`src/app.js:2041`).

**The exact inside area cannot be trusted everywhere [run].** `enclosure()` (`src/spaces.js:38`) gave 2,797 sf for both 560 sf living rooms and one 103 sf bedroom on the curved tower floor. The outline runs on into the balcony and the rooms next door.

### Inferences
- [inference] A bedroom between about 70 and 75 sf on Stroom's count could be under 70 sf inside the walls and still pass. That is a pass a wrong value could produce. Every pack rule on area must say which area it means.
- [inference] The first four facts to publish: `people`, `facade`, `corner`, `sharesWallWith`.

### Gaps
- Why `enclosure()` leaks on the curved floor was not traced. The same function cuts "Open to below" and "Open to the sky" (`src/app.js:183`, `237`), so a tag in one of those living rooms may cut too large a hole. That was not looked at on screen.
- The trial does not count a front door that opens straight outside as a home's entry (the sample on an open site gave none).

## Room tags: people, packs and homes

### Takeaway
Adding "people" to a room is small, but three lines block it today. A home should be found by the engine and then named by the person, not drawn as a group.

### Cited Findings
- `setRoom` stores any field it is given; an empty value clears it (`src/model.js:245-249`).
- **A tag that holds only `people` is deleted at once [run].** Line 248 keeps a tag only if it has `name`, `use`, `open` or `sky`.
- With `use: 'Bath', people: 4` the 4 is stored, but `room.people` stays empty [run]. With a use that has a load, the load wins over what the person typed: 9 people typed, 1 shown [run]. Cause: line 334 of `analyze.js`.
- Old projects replay unchanged: they have no such field. The reverse is weaker. An older Stroom opening a newer file would delete a people-only tag, by the same line 248.
- One tag counts per room. With two tags in a room, the first wins and the other is ignored without a word [run] (`src/analyze.js:329-330`).
- Room card: `roomCard` and `wireRoomCard` (`src/app.js:2035-2052`) serve both the old panel and the Studio, so one field added there appears in both [read].
- Labels: "N PEOPLE" is printed from `room.people` (`src/labels.js:24`), so labels follow by themselves.
- IFC export: rooms are not exported at all: "names, uses and areas: not supported yet" (`src/ifc.js:97`). People and packs would be lost there too.
- Tags follow a room when walls around it are edited (`keepTags`, `src/app.js:556-568`) and when all the walls round it are moved (`tagsWithin`, `src/edit.js:43-55`). Copy and paste leaves them behind [run].
- A group is only a list of ids (`src/model.js:253`). A deleted wall's id stays in the group [run].

### Inferences
- [inference] Smallest change for people: add `people` and `pack` to the keep test on line 248, and use `t.people ?? occupants(...)` on line 334.
- [inference] A home should be a tag too: `setUnit { id, x, y, set: { name, type: '2-bed', pack } }`, placed at a point inside its entry room. The engine finds the rooms through the doors. It survives wall edits the way room tags do. A group would go stale.

### Gaps
- An open-plan home whose entry opens straight into a shared space with no door would merge with it. Not tried.

## Where a pack should live

### Takeaway
Keep the pack's **content once in the project**, never edited after that, and put a **pinned reference** (id, version, hash) in an op. Then an old project always shows the same result, and undo and forks work as they do now.

### Cited Findings

| Option | For | Against |
|---|---|---|
| Whole pack inside an op | Replay just works | Each fork copies every op (`src/history.js:30-35`) and each level has its own stream (`src/levels.js:46-58`), so the pack is copied again and again |
| Separate file only | Small project | Lose the file and the project no longer says what it was checked against |
| Reference to "latest" | Always up to date | The same drawing gives new results without a step in its history |
| **Content once on the project, pinned reference in an op** | Opens anywhere, one copy, history stays honest | Needs a new field on the project and one new op |

- The project is one JSON saved whole (`src/history.js:88-101`). A tower floor's ops are 12 KB; the 14-level test tower is 574 KB. A rule pack as text would be small beside that.
- State must be a replay of ops, and `cloneState` keeps only the fields it lists (`src/model.js:260-262`). An unlisted field **vanishes in every preview and suggestion** [run]. A new field goes in `baseState` (31-33) and `cloneState`.
- `analyze(state, opts)` is a pure function. The app builds `opts` in one place, `aopts` (`src/app.js:165-173`), so pack content can be passed in there.
- An op Stroom does not know is ignored in silence [run] (`src/model.js:211-258` has no default).
- Opening a file needs only `branches`, `shell` and `branches.main` (`src/app.js:2411-2421`), so an extra field is accepted.
- Each level has its own op stream. "This building uses pack X" is a building fact. There is a pattern for that: `setLevel` is recorded as a step with `set` and `was`, and undo puts it back (`src/levels.js:129-137`, `src/app.js:1796`).
- The live site only allows calls to its own address (`vercel.json`, `connect-src 'self'`). Packs can come from Stroom's own site or from a file the person opens, not from another website.

### Inferences
- [inference] Put the reference in the level's state, not on the building. Then a fork can use version 2 while main stays on version 1, and the two can be compared. That is what forks are for.
- [inference] The three sharing models being compared need the same storage. Free, paid and firm-only differ in who may fetch a pack, not in how a project keeps it.
- [inference] An older Stroom that meets a newer file would drop the pack checks and say nothing. The file should list what it needs, and Stroom should say what it left out.

### Gaps
- Hashing in the browser (`crypto.subtle`) was not tried.

## Provenance: naming the pack, the rule and the author

### Takeaway
"Why is this wall here" already keeps the whole check record, so it can name the pack with little work. It shows only the message today.

### Cited Findings
- `wallWhy` returns full check objects in `breaks` and `fixes` (`src/suggest.js:65-76`). The screen prints only the message (`src/app.js:147-163`).
- With code advice off, "why" runs on geometry and notes only, because it uses the app's own options (`src/app.js:165-173`). So **a pack rule would never explain a wall unless its advice is switched on**.
- The full checks list shows source and status from `RULES` (`src/app.js:1937`). The Studio's Check tray shows the message and kind, no source (`src/studio/trays.js`, about 219-245).
- Ghost forks keep only message text for what they fix and cost (`src/suggest.js:144-145`), so the author is lost there.
- New walls and furniture keep only listed fields (`src/model.js:214`, `236`), so an extra "from" field would be dropped. `setFlags` sets any field on an existing item and could carry it with no change to the model [read, not run].

### Inferences
- [inference] Put four fields on each pack check: `pack`, `by`, `source`, `status`. Print `c.source ?? RULES[c.rule]?.source`. Three screens change: the checks list, the wall reason and the Check tray.
- [inference] A pack must not be able to write its own "verified". The status "verified" should mean Stroom's owner or a named reviewer checked it, with a date.
- [inference] Packs need their own switch and their own count. The count fields are fixed to three today: geometry, note and code (`src/analyze.js:816-819`).

### Gaps
- None found.

## Suggestions: a whole bathroom as one ghost

### Takeaway
Yes, a full bathroom can be offered, shown, made and undone as **one step**. Scoring it against a whole tower floor is too slow (about 6 a second), but scoring the **room by itself** gives 700 to 800 a second. Two other problems matter more than speed: Stroom cannot see when a piece stands inside a wall, and its score cannot tell good bathrooms apart.

### Cited Findings
**Method.** Headless Chromium 159 on a 4-core 2.1 GHz Linux machine. Stroom's own modules, served by `tools/serve.py`. Median of repeated runs after warm-up.

**Required output 3: timings.**

| Plan | `analyze()` alone | One suggestion tried (copy, change, analyse, score) |
|---|---|---|
| Sample two-bed (4 rooms, 9 pieces) | 1.9 ms | 2.0 ms |
| Same plan on an open site | 5.2 ms | 4.1 ms |
| Tower floor, two homes (18 rooms, 53 pieces) | 51 ms | 51 ms |
| Tower floor, one home (16 rooms, 41 pieces) | 42 ms | 43 ms |
| Tower ground floor | 27 ms | 28 ms |

In the real app, with the committed tower open and the app's own options, one tried change costs 64 ms on Ground, 174 ms on Level 2, 168 ms on Level 5 and 138 ms on Level 12.

**Suggestions are switched off on every tower level.** The search rests when an analysis takes over 80 ms (`src/app.js:639`), and all four levels measured were over.

**Bathrooms scored per second [run]:**

| Room | Candidates | Against the whole plan | Room by itself |
|---|---|---|---|
| Sample bath, test shell | 104 | 336 a second | 582 a second |
| Sample bath, open site | 104 | 133 a second | 869 a second |
| Tower Bath 2, in the real app | 88 | **5.8 a second** | **719 a second** |
| Same 88, five times over, in 8 ms slices so the screen stays live | 440 | not run | **806 a second** |

**Is the room-by-itself answer right? [run]** On the tower's Bath 2, all 88 agreed on overlaps, clearances and door swings. Reach on foot agreed for 70 of 88. In the other 18 the single room was the more lenient one. No candidate passed alone and then failed on the full floor, and none was missed. So: score alone, then confirm the best few on the full plan.

**One step [run].** A batch that removed three pieces and added three was previewed without changing the plan, then committed as one step, then undone as one step.

**The score cannot choose between good bathrooms [run].** 14 of the 88 had no complaint, and all 14 had exactly the same score. The author's order of preference has to come from the pack.

**All 14 of those stood partly inside a wall [run].** The lift wall is thicker than the others and reaches about 2 in into the room. The shower overlapped it by 63 sq in and the toilet by 35 sq in, and no check fired. See "Limits".

**One wall is not enough [run].** The trial puts all pieces along one wall. Bath 1 (71.7 x 74.7 in) got no candidates, because shower, toilet and basin in a line need 90 in. The tower's own Bath 1 uses more than one wall.

**There is a second way to suggest things.** `clearStair` in `src/studio/card.js:61-70` tries three door changes and offers one as a "Try: ..." button. It works on demand for the selected item, so it is the better model for "fill this bathroom" than the background search.

### Inferences
- [inference] The single room is more lenient on reach because its test body starts just inside the door (`openStarts`, `src/analyze.js:476`), while on an upper floor it walks from the stair (487).

### Gaps
- Timings on a phone or a slower laptop were not taken. A machine half as fast would halve the numbers.
- Agreement on reach was checked closely on one tower bathroom only.

## Layouts that adapt

### Takeaway
Stroom has good parts for moving, mirroring and spacing, but nothing that fits a set of pieces to a room. The first version should be a one-time suggestion, not a live layout.

### Cited Findings
**Reuse:**
- `xform` mirrors furniture correctly with a `flip` mark and carries room tags (`src/model.js:143-178`).
- `src/fit.js` (`ways`, 65) places equal widths among obstacles on a line. `src/distribute.js` (`arrange`, 13) spaces them.
- `src/rows.js` is the closest thing to a live adaptable layout: the rule is stored, solved again when the wall changes (`settleRows`, 65), keeps what the person changed by hand (`ownChange`, 259), and says no in words (`refusal`, 88).
- `catalog.js` sizes: custom `w` and `d` per piece.
- In the tower code, `meet` (16) stretches a wall to a curved facade and `side(m)` (33-39) mirrors a half floor.

**Missing:**
- Pieces along a wall with different widths, an order, and gaps taken from rules.
- Using two or three walls of a room.
- Variants with a preferred order.
- A room's real outline by its wall faces, for rooms that are not plain rectangles.
- Copying a room with its tag.

**Why not live yet [read].** Rows settle inside `applyOp`, where only walls are needed. A bathroom layout needs to know its room, and rooms are only found later, in `analyze()`.

### Inferences
- [inference] Offer the layout again when the room changes ("this bathroom could be laid out again") instead of moving the pieces. This also fits "never applied without a tap".

### Gaps
- `kiwi.js`, a constraint solver, was looked at for rows and not used (`docs/reuse.md:24`). Whether a layout across several walls needs one is for the methods research.

## Draft data shapes (required output 4)

### Takeaway
**DRAFT, for discussion.** Both shapes below were run against the real engine. They use rules Stroom already has.

### Cited Findings
**A requirement rule.** One fact, one comparison, and where it came from:

```js
// DRAFT. A pack is plain data: no functions, no formulas.
{ id: 'stroom/habitable', v: 1, name: 'Rooms you live in', by: 'Stroom',
  rules: {
    roomArea: { for: ['Bedroom'], fact: 'area', min: 70, level: 'hard',
                text: 'Bedroom at least 70 sf', source: 'IRC R304.1', status: 'recalled, to verify' } } }
```

**The owner's example, by number of people.** The numbers are an example only and have no source:

```js
// DRAFT. "One basin for every 2 people"
basins: { for: ['Bath'], fact: 'basins', per: { fact: 'people', each: 2 }, level: 'soft',
          text: 'One basin for every 2 people', source: 'example, no source', status: 'example' }
```

Run on the sample bath with one basin: 2 people, nothing raised; 4 people, "have 1, need 2"; people not given, the answer is **unknown**, not a pass.

**An adaptable bathroom.** Pieces in order along a wall; one may grow:

```js
// DRAFT. Order along the wall. `side` borrows the gap from an existing rule. `grow` takes the spare length.
{ id: 'shower-a', name: 'Shower in the corner, toilet, basin', for: 'Bath', rank: 1,
  put: [ { type: 'shower' },
         { type: 'toilet', side: 'wcSide' },
         { type: 'vanity', w: [24, 60], grow: true } ] }
```

The engine tries each wall, both hands and several basin widths. `rank` is the author's preference; it is needed because the score ties, and it was not in the trial.

**Using a pack, and saying where a layout came from:**

```js
// DRAFT. Content once on the project, reference in the history. Not run.
project.packs['sha256-...'] = { ...the pack... }
{ t: 'usePack', id: 'stroom/habitable', v: 1, hash: 'sha256-...', label: 'Using Rooms you live in, version 1' }
{ t: 'batch', ops: [...], from: { pack: 'stroom/habitable', v: 1, layout: 'shower-a' }, label: 'Shower in the corner, toilet, basin' }
```

**Placement strategy.** Shape only, not run as a rule. The facts it reads were run:

```js
// DRAFT. A wish, not a minimum: it adds to a score and never flags red.
wetOnCore: { for: ['Bath', 'Kitchen'], fact: 'sharesWallWith', of: ['Shaft'], prefer: 'yes', weight: 3 }
```

### Inferences
- [inference] Three outcomes, not two: met, not met, unknown. This keeps the rule "never a green tick that a wrong value could produce".

### Gaps
- How two packs that disagree combine is not covered here.
- These shapes were not compared with outside formats. That is another note.

## Tests: must-pass and must-fail examples

### Takeaway
They fit the current test page with no new tool. A pack can carry its own small plans, and a loop turns each into one PASS or FAIL line.

### Cited Findings
- `tests.html:15-16` has `ok(name, condition)` and `build(ops)`. It already loops over named plans and checks each (line 88). A pack example would be the same thing read from data: a name, a list of ops, and the rule ids that must and must not fire.
- The sample plan is about 1.1 KB as ops, so examples can travel inside the pack.
- Tests of the screens run in `tests/studio/run.py`. A test there already picks a use on the room card (line 1586), so a "people" field can be tested the same way.
- Tests and tools are not shipped to the live site (`tools/build_site.py`), so checking a pack in the live app needs that loop in `src/`.

### Inferences
- [inference] Every rule in a pack should need at least one plan that passes and one that fails before it can be shared. It is the cheapest proof that the rule does what its text says.

### Gaps
- None found.

## Limits

### Takeaway
The one to fix first: **furniture can stand inside a wall and Stroom does not say so**. Until that is fixed, a layout pack could offer a bathroom that does not fit.

### Cited Findings
- **Walls have no thickness in the furniture check.** `wallInside` (`src/analyze.js:272`) only asks whether a wall's centre line crosses the piece.
  - The sample's 60 in tub sits in a bath that is **55.5 in** wide between its walls. It overlaps them by 302 sq in, and the only message is about clear space beside it [run].
  - With a 14 in wall, a quarter of the toilet is inside the wall. No geometry check fires [run].
  - On tower Level 2, 6 of 53 pieces overlap a wall by more than 36 sq in. None is flagged [run].
- **Grid.** Checks use 6 in cells. Pieces can stand anywhere, but are checked on the nearest cells, within 3 in (`src/catalog.js:57`).
- **Rotation.** Furniture turns in quarter turns only (`src/catalog.js:48-82`, `xform` snaps to them). Along an angled or curved wall, a layout cannot follow.
- **Angled and curved walls** can be drawn today, although `CLAUDE.md` says they come later. Rooms next to them are still counted in square cells.
- **Security policy** (`vercel.json`): no `eval`, no calls to other websites. Packs must be data, not code.
- **Speed.** On a tower floor the time goes into curve and distance maths, and into one daylight loop (`src/analyze.js:543`) that measures every cell against every piece of glass. That loop was 23% of the time spent inside `analyze.js` on the tower and 34% on the sample.

### Inferences
- [inference] Adding a real "stands in the wall" check would flag Stroom's own sample plan, and `tests.html` line 28 expects that plan to have no hard problem. Start it as amber, and correct the sample.

### Gaps
- Tolerance is the owner's choice. A skirting's depth is normal; half a wall is not.

## Experiments, smallest first (required output 5)

### Takeaway
Six experiments. The first two answer the owner's bathroom example. Fix the wall-thickness check before number 5.

### Cited Findings
Line counts are estimates from the prototype (about 110 lines in all) plus screens and tests.

**1. Stroom's own five room rules as data. About 60 lines.**
- *Proves:* a check can come from data and change nothing for the person.
- *Files:* new `src/packs.js`, `src/analyze.js` (521-549), `tests.html`.
- *Done when:* every test still says PASS; old and new raise the same checks on the sample, a broken sample and three tower floors; the numbers in messages come from the rule; keys use the tag's id when there is one.
- *Stop if:* the five rules need more than a named fact and one comparison.

**2. "This bathroom is for 4 people." About 45 lines more.**
- *Proves:* the owner's example, from start to finish.
- *Files:* `src/model.js:248`, `src/analyze.js:334`, room card in `src/app.js:2035-2052`, `src/packs.js`, `tests.html`, `tests/studio/run.py`.
- *Done when:* a room takes a number of people without a use; what the person typed wins over the estimate; 4 people and one basin raises advice; no number says "unknown"; an old project opens unchanged.
- *Stop if:* architects say head count is not how they decide on bathrooms, and use bedrooms or home size instead. Then make the fact "bedrooms served".

**3. What is on each side of a wall. About 80 lines.**
- *Proves:* placement ideas can be stated: corner, facade, backs onto the core, which home.
- *Files:* new `src/sides.js`, `src/analyze.js` (return the door graph), `tests.html`.
- *Done when:* the tower's two-home floor gives two homes with the right entry doors; the living rooms are corners; Bath 2 is reported beside Risers on one side and Lift 1 on the other; the cost stays under 2 ms a floor.
- *Stop if:* homes cannot be told apart without the person tagging the corridor. Then ask for a tag instead of guessing.

**4. A pack that travels with the project. About 120 lines.**
- *Proves:* the same drawing gives the same answer later, and every finding names its author.
- *Files:* `src/model.js` (`baseState`, `applyOne`, `cloneState`), `src/app.js` (`aopts`, export and open, checks list, wall reason), `src/studio/trays.js`, `tests.html`.
- *Done when:* a pack opens from a file; it is stored once however many forks and levels there are; undo removes it; two forks can use two versions; findings show pack, author, source and status; a changed pack is refused because its hash is wrong; the pack has its own switch.
- *Stop if:* people want the newest version every time. Then the question is how to offer an update, not how to pin.

**5. "Lay out this bathroom." About 200 lines, after the wall-thickness fix.**
- *Proves:* one architect's layout can fill another architect's room.
- *Files:* new `src/layouts.js`, `src/studio/card.js` (the "Try: ..." button), `tests.html`, `tests/studio/run.py`.
- *Done when:* a tagged bathroom offers up to three layouts within one second on a tower floor; each is one step to make and one to undo; no piece stands in a wall face; the best three are confirmed on the full plan; when nothing fits it says what is short, for example "needs 90 in, has 75"; layouts can use two walls.
- *Stop if:* fewer than half of about ten real bathroom shapes get an offer an architect would keep.

**6. The tower's half floor on a second building. 300 lines or more.**
- *Proves:* the big idea, a home system spread round a different perimeter.
- *Files:* new `src/strategy.js`, with the half floor of `tests/bench/tower_apartments.js` rewritten as data, and a second labelled test floor.
- *Done when:* the data version redraws the current tower floor the same; on a second perimeter it places homes as ghosts, with walls meeting the facade; each room says which rule placed it; what does not fit is left empty and explained.
- *Stop if:* the second floor needs new hand-set coordinates. Then the system is a drawing, not a rule set, and architects should place homes by hand with layouts from number 5.

### Inferences
- [inference] Ship 1 and 2 together: 1 alone changes nothing a person can see.
- [inference] 3 and 4 do not depend on each other. 5 needs 1. 6 needs 3 and 5.

### Gaps
- The published housing systems chosen as the test case were not tried here. Experiments 2 and 5 are the natural place to put their numbers in.

## Corrections to the brief

### Takeaway
The brief is right in substance. These details need changing.

### Cited Findings
- `rules.js` has 65 entries (brief: about 60). `spaces.js` has 42 uses (brief: about 40).
- State also holds `rows`, the rows of openings (`src/model.js:260-262`).
- Not every change is an op on a plan. Adding a level, or repeating one, changes the project's list of levels directly (`src/levels.js`).
- Suggestions also flip doors (`src/suggest.js:79-106`), and rest on any floor that takes over 80 ms, which includes every tower level measured.
- "It cannot place a set of pieces" is true of the search. The preview and the "Try" button already accept a set.
- The tower is less of a system than the brief suggests: fixed coordinates for one floor shape, mirrored.
- The stack rule does nothing on a real site, because an open site has no stacks (`src/model.js:18`).
- `CLAUDE.md` says non-orthogonal walls come later. Angled and curved walls exist now.

### Inferences
- None.

### Gaps
- None.
