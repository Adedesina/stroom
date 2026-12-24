# Layout methods: how rules are declared, and which solvers can use them in a browser

**Date:** 2026-12-23.

**How each finding is marked**
- **[READ]**: I read the source code, package file or repository text itself.
- **[PAGE]**: I read a web page through a tool that summarises it. Facts are likely right, wording is not exact.
- **[EXTRACT]**: seen only as a search-engine extract. The paper itself was not opened.
- **[RECALLED]**: from memory, to verify.
- **[MEASURED]**: my own timing test, described under "Test set-up" in the room section.

**Main limit of these notes.** This session's network settings block arxiv.org, paulmerrell.org, cmu.edu, thecvf.com, archive.ymsc.tsinghua.edu.cn, doc.arcgis.com and docs.minizinc.dev. **No academic paper was read in full.** Everything about papers is an extract. The strongest evidence here is source code on GitHub, npm package contents, and the measurements. If arxiv.org is allowed, read FloorOpt (2612.15330) first, then "Spatial Precedent as Generative Resource" (2612.00528).

## 1. Which rule representations have worked, and what does one rule look like?

### Takeaway
The best model to copy is Infinigen Indoors: a **named list of hard constraints and a separate named list of weighted scores**, written with a small fixed vocabulary, and kept apart from the solver. Shape grammars and split rules describe one architect's style well, but they are procedures that generate. They cannot easily check a plan someone drew by hand, which is what Stroom does.

### Cited Findings

**Infinigen Indoors (CVPR 2024): declared constraints, separate solver**
- A whole problem is two dictionaries, both keyed by name: `constraints: dict[str, BoolExpression]` (hard) and `score_terms: dict[str, ScalarExpression]` (soft). [READ] — [result.py](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen/core/constraints/constraint_language/result.py)
- The language sits in `constraint_language/`; the solver sits in a different folder, `example_solver/`. The rules do not mention the solver. [READ] — [repository](https://github.com/princeton-vl/infinigen)
- Its real bathroom rules (lines 1357 to 1410), shortened. [READ] — [home.py](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen_examples/constraints/home.py)
  ```python
  constraints["bathroom"] = bathrooms.all(lambda r: (
      mirror.related_to(r).related_to(r, cu.flush_wall).count().equals(1)
      * sink.related_to(r).count().equals(1)
      * toilet.related_to(r).count().equals(1) ...))
  score_terms["toilet"] = rooms.all(lambda r: (
      toilet.distance(doors).maximize(weight=1)
      + toilet.distance(sink).maximize(weight=1)
      + cl.accessibility_cost(toilet, furniture, dist=2).minimize(weight=10)))
  constraints["bathtub"] = bathrooms.all(lambda r: (
      bathtub.related_to(r).count().in_range(0, 1) ...))
  ```
- What it can say: counts and ranges; "against wall", "on top of", "shares an edge", "is a neighbour of"; distance; clear space in front (`accessibility_cost`); facing (`focus_score`); alignment; free floor area; symmetry; volume. [READ] — [geometry.py](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen/core/constraints/constraint_language/geometry.py), [relations.py](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen/core/constraints/constraint_language/relations.py)
- Hard and soft: hard rules are true or false. Soft rules are numbers added up, each with a `weight`. `hinge(low, high)` means "no cost inside this range". [READ] — [home.py](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen_examples/constraints/home.py)
- Because rules have names, a user can run only some of them by name (`consgraph_filters=["counter","sink"]`). [READ] — [HelloRoom.md](https://github.com/princeton-vl/infinigen/blob/main/docs/source/HelloRoom.md)
- It is slow: another paper reports 50.85 minutes on average per indoor scene on 4 Xeon Gold 5320 processors. [EXTRACT] — [arXiv 2504.16930](https://arxiv.org/html/2504.16930v2)

**Holodeck (CVPR 2024): a very small relation vocabulary**
- One rule is one line of text: `coffee table-0 | middle | near, sofa-0 | in front of, sofa-0 | center aligned, sofa-0 | face to, sofa-0`. [READ] — [prompts.py](https://github.com/allenai/Holodeck/blob/main/ai2holodeck/generation/prompts.py)
- The whole vocabulary is about ten words: edge, middle, near, far, in front of, around, side of, left of, right of, center aligned, face to. "Near" is defined as 50 to 150 cm. [READ] — [prompts.py](https://github.com/allenai/Holodeck/blob/main/ai2holodeck/generation/prompts.py)
- The weights are **inside the solver**, per type of relation (global 1.0; relative, direction and alignment 0.5; distance 1.8), so a rule author cannot say how much one rule matters. "Edge" is treated as hard. [READ] — [floor_objects.py](https://github.com/allenai/Holodeck/blob/main/ai2holodeck/generation/floor_objects.py)
- The solver is a depth-first search on a grid with a 30-second limit. When a piece has no place, it saves the partial layout and carries on. [READ] — [floor_objects.py](https://github.com/allenai/Holodeck/blob/main/ai2holodeck/generation/floor_objects.py)

**Merrell et al. 2011 and Make it Home 2011: weighted design guidelines**
- Merrell: interior design guidelines become terms in a density function; pieces the user places by hand become constraints; a sampler offers suggestions. This is very close to Stroom's "ghost" idea. [EXTRACT] — [Stanford project page](https://graphics.stanford.edu/projects/furniture/)
- It ran on a graphics card (NVIDIA GTX 480), 10,000 iterations per parallel chain, and was tested with 18 people in five room types. A secondary summary says answers took under one second. [EXTRACT] — [author copy](http://vis-ucb-maneesh.stanford.edu/papers/furnitureLayout/furniture.pdf)
- People with no design training made measurably better arrangements when suggestions were available. [EXTRACT] — [Princeton abstract](https://www.cs.princeton.edu/courses/archive/spring11/cos598A/abstracts/Merrell11.html)
- Make it Home: learns relations from example rooms, turns them into one cost function (access, visibility, clear path between doors), then uses simulated annealing. [EXTRACT] — [UCLA paper](https://web.cs.ucla.edu/~dt/papers/siggraph11/siggraph11.pdf)

**SceneMotifCoder (3DV 2025): a rule learned from an example**
- Learns a reusable "meta-program" from one example arrangement ("a stack of seven plates") and makes variants of it. Running it on more examples improves the program. [READ] — [README](https://github.com/3dlg-hcvc/smc)
- The saved item is a description plus a `code_string`, meaning executable code. [READ] — [library.py](https://github.com/3dlg-hcvc/smc/blob/main/libraries/library.py)

**Shape grammars**
- Duarte's grammar for Siza's Malagueira houses has three parts: a **shape grammar** (form), a **description grammar** (requirements and other viewpoints), and **heuristics** that steer towards the brief. It was built from 35 houses designed between 1977 and 1996. [EXTRACT] — [Environment and Planning B 2005](https://econpapers.repec.org/RePEc:sae:envirb:v:32:y:2005:i:3:p:347-380), [MIT thesis](https://dspace.mit.edu/handle/1721.1/8189)
- It works by repeatedly cutting rectangles, placing four zones (patio, living, services, sleeping) and the staircase. Designers were asked to use it for specific clients. [EXTRACT] — [MIT thesis](https://dspace.mit.edu/handle/1721.1/8189)
- What one rule looks like: "a rectangle labelled *lot* may be cut across its width into *patio* and *inside*, if each part stays within these limits". [RECALLED, to verify]
- Later work by Eloy and Duarte is a "transformation grammar" for adapting existing Lisbon flats, again pairing shape with description. [EXTRACT] — [Penn State](https://pure.psu.edu/en/publications/transformation-grammar-for-housing-rehabilitation-from-a-specific/)

**CityEngine split rules**
- One rule divides a length into parts. Sizes can be absolute, relative (`'`, a share of the whole) or floating (`~`, stretches to use what is left). A repeat switch fits as many whole parts as possible and adjusts them so nothing is cut. [EXTRACT] — [CityEngine split](https://doc.arcgis.com/en/cityengine/latest/cga/cga-split.htm)

**Habraken's zones and margins**
- Zones are strips running along the building. Margins are the bands between them. A room must cross a zone fully and **start and end inside a margin**. Sectors are clear lengths of a zone. [EXTRACT] — [Tandfonline case study, 2020](https://www.tandfonline.com/doi/full/10.1080/13467581.2020.1800472)
- I found no published software that computes Habraken's zones and margins directly.

**Alexander's patterns**
- A pattern pairs a context, a problem and a solution. A 2023 paper says turning Alexander's work into practical tools is still an open gap. [EXTRACT] — [Urban Planning 2023](https://www.cogitatiopress.com/urbanplanning/article/download/6688/3234)
- A 2025 paper uses a language model to turn the patterns into a computable design and evaluation tool. [EXTRACT] — [MDPI Buildings 15/14](https://www.mdpi.com/2075-5309/15/14/2400)

**Room graphs**
- Graph2Plan: each room is a node (type, size, position), each adjacency is an edge, and the user can edit both. [EXTRACT] — [arXiv 2004.13204](https://arxiv.org/abs/2004.13204)

**Learned generators (short note)**
- HouseDiffusion takes a bubble diagram but cannot be given numeric constraints, and depends on large plan datasets. A competing paper says most of its samples break the requested room connections (a rival's claim). [EXTRACT] — [HouseDiffusion](https://openaccess.thecvf.com/content/CVPR2023/papers/Shabani_HouseDiffusion_Vector_Floorplan_Generation_via_a_Diffusion_Model_With_Discrete_CVPR_2023_paper.pdf), [GSDiff](https://arxiv.org/pdf/2408.16258), [LLM with verifiable rewards](https://arxiv.org/pdf/2605.14117)
- These do not suit this project. They hold no rule that can be named, switched off, credited to an architect or shown as the reason for a placement.

### Inferences

| Representation | One rule is | Good at | Weak at | Fit for Stroom |
|---|---|---|---|---|
| Named constraints + weighted scores | "toilet: 24 in clear in front, hard" | Checking **and** suggesting from the same rule | Does not capture overall style | **Best base** |
| Relation words | "basin, near door" | Easy to write and read | Vague; needs numbers | Use as the wording |
| Split rules | "3-bed, then 2-beds that stretch" | Strips, facades, repeats | Rooms with free placement | Good for the perimeter |
| Zones and margins | "bedroom starts in zone A, ends in margin AB" | A unit that varies in depth | Little computed precedent | Good for the unit |
| Room graph | "bath next to hall" | Topology | Says nothing about size | Needed inside a unit template |
| Shape grammar | "replace this shape with that" | One architect's style | Cannot easily check a hand-drawn plan | Borrow ideas only |
| Patterns | context, problem, solution | Explaining why | Not computable alone | Use as the rule's text |

- **Checking and generating are different abilities.** Constraints do both. Grammars and split rules mainly generate. Stroom checks what a person drew, so constraints have to be the base.
- **Weights must belong to the rule, not to the solver.** Holodeck shows the problem: change the solver and the architect's priorities change too.
- **Do not store rules as code.** Infinigen and SceneMotifCoder use Python. Stroom blocks `eval` and `new Function`, and running a stranger's code is unsafe. A pack should be JSON that uses a fixed list of rule types.
- **Duarte's three parts match the brief's three layers closely**: description grammar (requirements), shape grammar (layouts), heuristics (strategy). This supports the three-layer frame.

### Gaps
- Exact formulas and weights in Merrell and in Make it Home: papers blocked.
- How long it takes an architect to write a grammar or rule set: no figure found.
- No evidence found of any of these rule sets being shared between practices.

## 2. How can a known good plan be adapted to a new outline?

### Takeaway
Keep the plan's topology fixed, change only dimensions within declared ranges, and switch to another variant when the range runs out. Old and new work points this way, but I found **no strong comparative evidence** on quality.

### Cited Findings
- **Deformable templates** (Peng, Yang, Wonka 2014): templates tile a domain with no gaps or overlaps. First a discrete step picks approximate positions, then a continuous step refines the shapes. It uses the Gurobi solver. One example fills a pentagon-shaped building with rooms, all connected to the elevators by one corridor. [EXTRACT] — [Bath repository copy](https://purehost.bath.ac.uk/ws/files/153552153/layoutTemplates_sig14.pdf), [ACM](https://dl.acm.org/doi/10.1145/2601097.2601164)
- **Case-based design, 1990s**: CADRE changed dimensions first and topology second. SEED-Layout added, removed or changed units, only for rectangles, and stressed that adaptation should be **interactive**. FABEL used generate-and-test and constraints. [EXTRACT] — [review of building design applications](https://www.researchgate.net/publication/220306676_Case-based_design_A_review_and_analysis_of_building_design_applications), [AI EDAM review](https://www.cs.auckland.ac.nz/~ian/papers/cbr/aiedam.pdf)
- **Retrieve then adapt, 2026**: takes similar plans from 80,000 (RPLAN) and fits them to a drawn boundary. Closer matches adapted better. [EXTRACT] — [arXiv 2612.00528](https://arxiv.org/pdf/2612.00528)
- A third-party explainer says that in 100 tests the mean adaptation score was 0.883 and 90 plans scored at least 0.80. **Not checked against the paper**, and the score is the authors' own. [EXTRACT] — [arxivlens](https://arxivlens.com/explained/spatial-precedent-as-generative-resource-a-retrieval-and-adaptation-framework-for-residential-floor-plan-design-9346-3869734)
- **Graph2Plan** also retrieves a plan's room graph, moves the nodes inside the new boundary, and lets the user edit before a network draws the plan. [EXTRACT] — [arXiv 2004.13204](https://arxiv.org/pdf/2004.13204)
- **Dimension-only solving**: linear programming was used to size a fixed rectangular arrangement around 1989; area is handled by approximating it with linear limits. [EXTRACT, poor scan] — [ACM paper](https://dl.acm.org/doi/pdf/10.1145/74382.74403)

### Inferences
- "Closest case adapts best" means a unit pack should hold **several variants, each with the range of widths and depths it was designed for**. The tool picks the variant that fits, then stretches it. That is safer than stretching one plan far.
- Dimension-only solving is a small problem on a 6-inch grid. A unit of 6 to 10 rooms has only a few movable lines in each direction. Kiwi (section 5) can keep strong and weak preferences while a wall is dragged, but its results are not snapped to the grid and it cannot choose between variants.
- Area is width times depth, so it is not linear. Fix one direction first, or try every depth on the grid.

### Gaps
- No timings found for the 2014 template paper or for dimension-only solving.
- No comparison of "stretch one template" against "choose among variants".

## 3. Room scale: is trying every layout enough?

### Takeaway
**Yes up to about four fixtures. Partly at five. No at six.** With pruning, a four-piece bathroom gives three different layouts in about 10 ms. At six pieces, simulated annealing gives the same best answer in about 0.2 s, where a full proof takes about 13 s.

### Cited Findings
- I found no paper that enumerates bathroom layouts with a plumbing wall; the nearest work uses annealing or sampling. [EXTRACT] — [Infinigen Indoors](https://arxiv.org/html/2406.11824v1), [constrained furniture layouts by rejection sampling](https://arxiv.org/pdf/1711.10939)
- Infinigen's default is 300 annealing steps for large, 200 for medium and 50 for small objects. [READ] — [base_indoors.gin](https://github.com/princeton-vl/infinigen/blob/main/src/infinigen_examples/configs_indoor/base_indoors.gin)

**Worked example: 8 x 10 ft bathroom, tub + shower + toilet + basin [MEASURED]**

| Step | Layouts left |
|---|---|
| Each piece against any wall, any 6-inch position, clear of the door swing | 25 x 41 x 45 x 49 |
| Multiply | 2,260,125 |
| No bodies or front spaces in conflict | 23,247 (about 1%) |
| Every piece can be reached by a 2 ft wide path from the door | 17,830 |
| Different combinations of "which piece on which wall" | 151 |

**All rooms tested [MEASURED]**

| Room | Pieces | All combinations | Visit every valid layout | Best 3, with pruning | Annealing, 200 ms: runs reaching the best |
|---|---|---|---|---|---|
| 6 x 9 ft | 3 | 20,700 | 9 ms (9 layouts) | 2 ms | not run |
| 8 x 10 ft | 4 | 2.3 million | 352 ms | 10 ms | 9 of 9 |
| 10 x 12 ft | 5 | 602 million | stopped at 30 s | 184 ms | 9 of 9 |
| 12 x 14 ft | 6 | 162 billion | stopped at 30 s | 13.4 s | 8 of 9 |

- At 1,000 ms, annealing reached the best answer in 9 of 9 runs for all three larger rooms.
- With pruning, the six-piece room showed its first valid layout after 15 ms and its best after 4 s. The rest of the 13 s was spent proving nothing was better.
- Trying positions every 1 ft instead of 6 inches was much faster (0.6 s for six pieces) but missed the best answer every time. Scores, lower is better: 9.21 against 8.15 (four pieces), 16.1 against 13.48 (five), 20.6 against 20.1 (six).
- **Cross-check:** CP-SAT, an independent solver, found the same best scores for all three rooms on a slightly simplified rule set.

**Test set-up, so the numbers can be judged**
- Plain JavaScript, one thread, Node 22.24 (V8 12.4), Intel Xeon 2.10 GHz. **Not run in a browser or on a phone.** Median of 7 runs for "best 3"; single runs for "visit every".
- Rules were JSON data; the solver had no bathroom knowledge. Four hard rules (no overlap, clear front, clear door swing, reachable) and four soft ones (toilet not facing the door, basin near door, few wet walls, no small gaps).
- Fixture sizes and clearances were **test assumptions, not code values**: toilet 30 x 30 in, basin 24 x 24, tub 60 x 30, shower 36 x 36, each with 24 in clear in front.
- Every piece backs onto a wall. No free-standing pieces, windows, mirrored fixtures or odd-shaped rooms.
- Code is in the session scratch folder only: `/tmp/claude-0/s/122595840053/scratchpad/bench/room.mjs`

### Inferences
- **A bad pack can reject a good plan.** The common 5 x 8 ft three-piece bathroom had *no* valid layout in my test, because I asked for 24 in clear along the whole tub. At 6 or 12 in it worked. So every pack should carry **example plans that must pass**, and the tool should run them before the pack can be used.
- **"Three best" is not "three different".** In the 10 x 12 ft room the top three had equal scores and differed only in the tub's wall. Ghosts need a stated measure of difference, such as "different wet wall".
- Pruning works because most pairs of positions clash. Rules between two pieces are cheap: work them out once in a table. Rules about the whole room (reachable) should run last.

### Gaps
- Real speed on a phone or tablet, and in Safari.
- Whether architects agree with the ranking. Speed says nothing about quality.

## 4. Unit and perimeter scale: placing units round a building

### Takeaway
Laying units along a facade is close to a one-dimensional problem, and dynamic programming solves it exactly and quickly. The closest published method, FloorOpt (December 2026), uses it, with integer programming as the fallback. Core and corridor position should be tried separately, as a short list of options.

### Cited Findings
- **FloorOpt** (preprint, 9 December 2026) treats a whole floor as one problem. It combines a limited set of access options, **dynamic programming or integer programming to choose unit outlines**, then room refinement, with feedback when a unit's rooms cannot be built. [EXTRACT] — [arXiv 2612.15330](https://arxiv.org/abs/2612.15330)
- It uses integer programming when unit types are mixed or when the simpler interval method cannot cover the facade. One example is a stepped outline with three cores. A table lists 21/21 authored cases and 10/10 real outlines, but the extract does not say what was counted. [EXTRACT] — [arXiv PDF](https://arxiv.org/pdf/2612.15330)
- **US patent 11727173** describes placing zones first, then repeatedly adding whichever unit type is furthest below its target share. That is a greedy method, not an exact one. [EXTRACT] — [patent](https://patents.justia.com/patent/11727173). The legal side is for another researcher.
- **Integer programming for whole floors is heavy.** An office planning study solved only small to medium cases close to optimally. [EXTRACT] — [arXiv 2107.05036](https://arxiv.org/pdf/2107.05036)
- Co-Layout (2025) has thousands of integer variables and solves a coarse grid first, then a fine one. [EXTRACT] — [arXiv 2511.12474](https://arxiv.org/html/2511.12474v1)

**My perimeter test [MEASURED]**: three unit types, each with a width range and a preferred width; a small table says which types like to be neighbours; only 3-beds may take a corner; best 3 results kept.

| Perimeter | 6-inch steps | Time |
|---|---|---|
| 240 ft | 480 | 25 ms |
| 400 ft | 800 | 92 ms |
| 600 ft | 1,200 | 659 ms |

- The rule "2-beds sit between 3-beds" was just four numbers: 3B next to 2B costs 0, 2B next to 2B costs 1, 3B next to 3B costs 4. The 400 ft result alternated all the way round: 3B 38 ft, 2B 28 ft, 3B 38 ft, and so on.
- **Limits:** rectangle only, single depth, no core or corridor, and the join where the loop closes was not checked. Median of 5 runs, same machine as above.

### Inferences
- Placement strategy can be plain data: **width range per type, which types may take a corner, neighbour preferences, target mix**. No code is needed.
- The three best results differed only by 6 inches in a few widths. Keep one result per *order of units*, then adjust widths.
- Try a handful of core and corridor options, solve the facade for each, and compare. This is also how the FloorOpt extract describes access.
- A wavy perimeter, like the one in Stroom's test tower, can be measured as length along the facade. Depth and tight curves then need their own check.

### Gaps
- No published run times found for perimeter packing. FloorOpt's timing section was not visible.
- I found no academic source on dynamic programming for apartments apart from FloorOpt.

## 5. Which solvers can run in the browser?

### Takeaway
Start with **no library**: plain JavaScript in a Web Worker is fast enough for a room. If a real solver is needed later, **cpsat-js** (2.2 MB compressed) and **clingo-wasm** (0.9 MB) look most practical, because both have a single-threaded build that needs no special server headers.

### Cited Findings
Versions, dates and licences come from the npm registry on 2026-12-23. Sizes were measured from the downloaded packages. [READ]

| Library | Version, last change | Licence | Main file, gzip | Threads needed? | Explains failure? |
|---|---|---|---|---|---|
| [cpsat-js](https://www.npmjs.com/package/cpsat-js) | 1.6.0, 2026-12-05 | **Unclear**: package.json says Apache-2.0, LICENSE file is MIT | 2.2 MB | No (portable build) | In the raw data format only |
| [or-tools-wasm](https://github.com/Axelwickm/or-tools-wasm) | 2.2.1, 2026-12-04 | Apache-2.0 | 1.85 MB Brotli (their figure) | Optional | Not checked |
| [clingo-wasm](https://github.com/domoritz/clingo-wasm) | 0.6.0, 2026-08-06 | Apache-2.0 | 0.93 MB | Optional | Not mentioned |
| [minizinc](https://github.com/MiniZinc/minizinc-js) | 4.6.1, 2026-12-15 | MPL-2.0 | 5.6 MB | Runs in a worker | No sign of FindMUS |
| [z3-solver](https://github.com/Z3Prover/z3/blob/master/src/api/js/PUBLISHED_README.md) | 5.5.0, 2026-12-05 | MIT | 9.3 MB | **Yes**, needs COOP/COEP headers | Yes, unsat core calls present |
| [highs](https://github.com/ERGO-Code/highs-js) | 1.16.1, 2026-12-17 | MIT | 1.4 MB | No, single thread | Partly, see below |
| [glpk.js](https://github.com/jvail/glpk.js) | 5.0.0, 2025-12-23 | **GPL-3.0** | 0.13 MB | No | Not checked |
| [@lume/kiwi](https://github.com/lume/kiwi) | 0.4.4, 2024-09-17 | BSD-3-Clause | about 0.01 MB | No | Not checked |
| [yalps](https://github.com/IanManske/YALPS) | 0.6.4, 2025-12-24 | MIT | under 0.01 MB | No | No |

- cpsat-js is one person's project with 7 stars. or-tools-wasm has 81 stars. Neither is an official Google release. [PAGE] — [cpsat-js](https://github.com/owen-lacey/cpsat-js), [or-tools-wasm](https://github.com/Axelwickm/or-tools-wasm)
- cpsat-js's documented calls do not include two-dimensional no-overlap. [READ] — [cpsat-js package](https://www.npmjs.com/package/cpsat-js)
- clingo-wasm loads its file from a public CDN by default. Stroom's `connect-src 'self'` would block that, so its own URL must be passed to `init`, which also selects the single-thread build. [PAGE] — [clingo-wasm](https://github.com/domoritz/clingo-wasm)
- Kiwi has strengths `required`, `strong`, `medium` and `weak`. It handles linear relations only, so it cannot say "left of **or** right of". Strengths [READ], the limit on "or" [RECALLED]. — [kiwi](https://github.com/lume/kiwi)
- A text search found no `new Function` or `eval(` in any of the eight packages opened except z3-solver, where one match was not inspected. or-tools-wasm was not opened. None was tested under Stroom's real security policy. [READ]

**CP-SAT against plain JavaScript [MEASURED]** (cpsat-js portable build, one thread, Node; WASM start-up 40 ms)

| Room | CP-SAT | Plain JavaScript with pruning |
|---|---|---|
| 4 pieces | 226 ms | 12 ms |
| 5 pieces | 289 ms | 103 ms |
| 6 pieces | 1.2 s | 9.2 s |

Both proved the best answer, with the reachability rule left out. CP-SAT returned one layout, not three.

### Inferences
- For 3 to 5 pieces a solver library is slower than plain code and adds a download. It starts to pay at about 6 pieces, or when a *proof* is needed.
- GPL-3.0 makes glpk.js a poor choice for a product that may have a paid side. HiGHS and YALPS cover the same need. This is a flag for the owner, not legal advice.

### Gaps
- Safari and phone behaviour, and memory use.
- Whether adding COOP/COEP headers would break anything on Stroom's site.

## 6. How do methods explain failure and explain a placement?

### Takeaway
To explain failure, find a **minimal conflict set**: the smallest group of rules and pieces that cannot all hold together. At room scale this needs no library. Re-running my solver with rules removed one at a time found one in under 25 ms. To explain a placement, keep each rule's score separate instead of only the total.

### Cited Findings
- A minimal unsatisfiable core is a set of constraints that cannot all be met, but can be once any one is dropped. [EXTRACT] — [Wikipedia](https://en.wikipedia.org/wiki/Unsatisfiable_core)
- One problem often has **several** such sets, so one explanation can hide another. [EXTRACT] — [Liffiton and Sakallah](https://sun.iwu.edu/~mliffito/publications/jar_liffiton_CAMUS.pdf)
- **CP-SAT** reports a conflict among chosen assumptions, with no guarantee it is minimal. It is reduced only when running **one thread and with no objective**; otherwise it lists every assumption. [READ] — [cp_model.proto](https://github.com/google/or-tools/blob/main/ortools/sat/cp_model.proto) (text read in the cpsat-js package)
- There is an open bug: CP-SAT can blame something that was never an assumption. The proposed fix was still open in December 2026. [PAGE] — [or-tools PR 5539](https://github.com/google/or-tools/pull/5539)
- **HiGHS** can look for a conflicting subset, but only for linear problems or the relaxed version of an integer one, so it can miss conflicts caused by whole-number choices. [READ] — [highs-js types](https://github.com/ERGO-Code/highs-js)
- **MiniZinc's FindMUS** lists conflicting constraints and shows the names given to them. [EXTRACT] — [handbook](https://docs.minizinc.dev/en/stable/find_mus.html). The word "findmus" does not appear in the browser package's WASM or data files, so it is probably not included. [READ]
- No source found applies conflict sets to furniture or floor plans.

**My conflict test [MEASURED]**

| Request | Answer | Solver runs | Time |
|---|---|---|---|
| 5 x 8 ft: toilet, basin, tub | Rule "clear space in front" conflicts with these three pieces | 7 | 5 ms |
| 5 x 7 ft: toilet, basin, tub, shower | Toilet, tub and shower do not fit, whatever the rules | 8 | 4 ms |
| 5 x 6 ft: toilet, basin, tub | Rule "reachable" conflicts with these three pieces | 7 | 2 ms |

### Inferences
- **Named rules make explanations possible.** A rule needs an ID, plain text and a source. Then a failure can read: "No layout fits. 'Clear space in front, 24 in' (from this pack) conflicts with toilet + basin + tub in 5 x 8 ft. Try 12 in at the tub, or remove one piece."
- The conflict found depends on the order in which rules are removed. Say "one reason is", never "the reason is".
- To explain a placement, show the rules that decided it: "basin here: near the door; same wall as the toilet". Also useful is the best rejected alternative and the rule it lost on.
- If annealing finds nothing, that is **not** proof that nothing fits. Only a full search or a solver may say "no layout fits". Otherwise say "none found in the time allowed". This protects the rule against false green ticks.

### Gaps
- Conflict search was timed only on small rooms of 3 to 4 pieces. A large room that nearly fits could be much slower.
- No evidence found on which form of explanation designers prefer.

## 7. What this means for Stroom

### Takeaway
Use **one JSON rule format of named, sourced rules** for all three layers. Add templates with ranges for layouts, and width ranges plus neighbour preferences for placement. Start with **bathrooms, using plain JavaScript in a Web Worker and no library**.

### Which representation for each layer

| Layer | Representation | Method | Closest precedent |
|---|---|---|---|
| 1. Requirements | Named hard rules and weighted soft rules, from a fixed list of rule types | Check directly | Infinigen Indoors |
| 2. Layouts that adapt | Variants with fixed topology, each with a valid range of width and depth; rooms start and end within margins | Pick a variant, then solve dimensions | Peng 2014; Habraken; CADRE |
| 3. Placement strategy | Width range per unit type, corner permission, neighbour costs, target mix | Dynamic programming, once per core option | FloorOpt; CityEngine split |

### Sketch of one rule
The values and names below are placeholders to show the shape. They are not real standards.
```json
{ "id": "wc-front-clear", "type": "frontClear", "applies": { "use": "Bath", "piece": "wc" },
  "value": 24, "unit": "in", "strength": "hard",
  "text": "Keep clear floor in front of the toilet",
  "source": "…", "status": "recalled, to verify" }
```
- `strength` is `hard`, or `soft` with a `weight`. **"Hard" means the ghost generator will not offer a layout that breaks it.** It must never block the person drawing, which keeps Stroom's "drawing is free" rule.
- `type` must be one Stroom already knows. The same type drives the check, the ghost and the explanation.

### Which method to start with for a room
1. Work out every wall position for each piece, and a table of which pairs clash.
2. Up to 4 pieces: search everything with pruning (about 10 ms in the test).
3. 5 or more pieces: run annealing for about 0.2 s and show ghosts at once.
4. Offer 3 ghosts that differ in a way a person can see, such as a different wet wall.
5. If a full search finds nothing, show one minimal conflict. If annealing finds nothing, say only "none found yet".

### Smallest useful experiment
- One bathroom pack: about 8 rules, 4 to 5 pieces, and 3 reference plans that must pass.
- A pack that rejects its own reference plans cannot be used until fixed. My 5 x 8 ft test shows this will happen.
- A good test of sharing: change one number in the pack and see the ghosts and the explanations change, with no change to the solver.

### What not to do yet
- No solver library until a room or unit is shown to need one. The first to try would be cpsat-js, after its licence mismatch is settled.
- No shape grammar engine and no learned generator.
- No rules stored as code.

### Confidence
- **High:** separate the rules from the solver; plain JavaScript is fast enough for 3 to 5 pieces on a desktop-class processor.
- **Medium:** dynamic programming for the perimeter. My test left out cores, corridors and depth, and FloorOpt was seen only as an extract.
- **Low:** how well adapted unit plans will satisfy architects. No strong evidence was found either way.
