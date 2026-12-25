# Share the rules, not just layouts

One architect can pass a way of planning to another if Stroom stores it as a **rule pack**: a small file of rule cards. Each card says where the rule applies, what it needs to know, what it measures, what the limit is, why, and who says so, and it comes with test rooms that must pass and test rooms that must fail. Passing an adapting floor plan between firms already exists, because Finch lets an architect publish one to a library for everyone. We found no product that passes on the rules behind a plan with an author and a source on each, so that is the part worth building. **Start with your bathroom example.** Stroom is close to it: its five room rules were rewritten as plain data and gave the same answers as today's code on 10 of 10 plans. "Four people need two basins" has no source in anything we read, so it belongs in a pack as its author's own rule. Layouts that adapt come next. The fault that held them back, furniture standing inside a wall unnoticed, was fixed on 24 December 2026. Spreading 2-bed and 3-bed homes round a perimeter comes last, because the only working proof is our own small test on a plain rectangle. Share packs as files that stay private until published, and leave payment until strangers are reusing each other's packs.

**How to read the evidence.** Each claim is marked. *Read* means the source was opened and the passage read. *Tested* means we ran it. *Search only* means we saw a search engine's summary and not the page. Everything about what Stroom should do is my judgement. Sources were checked in December 2026.

## "Rules" are four kinds of knowledge, and each is stored differently

You asked how one architect's system can be reused on another building. That becomes answerable once "system" is split up. The notes began with three layers, and the evidence supports adding a fourth underneath: shared words and measures.

| Layer | Example | How Stroom should store it | How ready it is |
|---|---|---|---|
| **Words and measures** | What counts as a bathroom, the core, "backs onto", "people sharing it", "people using it at the same time", or area | A fixed list built and tested by Stroom | Partly there |
| **Requirements** | "Enough basins for the people sharing" | A rule card | Nearly ready |
| **Layouts that adapt** | Shower in the corner, then toilet, then a basin that can grow | A layout card, with the range of sizes it was designed for | Can start: the wall fault is fixed |
| **Placement** | "3-beds take the corners, 2-beds sit between them" | Rule cards that express a wish, plus a short description of each home type | Early |

The bottom layer matters most for sharing. A pack that says "backs onto the core" only travels if both architects mean the same thing by "core". Two published formats keep their measuring functions apart from their rules ([OpenBimRL](https://github.com/RUB-Informatik-im-Bauwesen/OpenBimRL/blob/main/doc/README.en.md), [BIM-kit](https://github.com/vjirgale/bimkit/blob/main/RMS/RuleAPI/Methods/RelationMethods.cs), read). BIM-kit, a research tool tried on kitchens, also used one rule language both to check a room and to furnish it. So requirements and placement can share one card. Our notes differed on whether layouts can use it too. I give them a card of their own, because a layout describes an arrangement and not a test.

These layers are for storing knowledge, not for interviewing people. Architects seem to hold all of them together inside an example plan, so authoring should start from a drawing. "Efficient" also has to become a measure. The first architect must say whether it means area per home, facade per home or something else, or nobody can tell whether the second building is efficient too.

## Finch already shares adapting plans; we found none that share the rules

**Sharing a plan that adapts is not the same as sharing a system** (owner's point, 24 December 2026). A plan that adapts is one answer that stretches. Hand it on, and the next architect can reuse that answer, but not make a different one and know it is still right. A system is the reasoning that produced the answer: what must be true, how much of it, why, and who says so. It can judge a room its author never drew, and it can say where it stops applying. The test is simple: throw the original plan away. If the next architect can still design a good bathroom from what is left, a system was shared.


| What you want | Nearest thing found | What is missing |
|---|---|---|
| Save a home that adapts | Finch: each wall is Stretchable, Fixed length or Extendable. This controls the wall's length, not its position ([Finch docs](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library), read) | Little. Borrow the idea |
| Pass it to another firm | Finch: a switch publishes the plan "to the shared Finch library for everyone" ([Finch docs](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper), read) | No author, source or licence is listed, and an upload never updates an earlier one |
| Different versions for corners and ends | TestFit: up to three variants per position, and a person's swap survives later changes ([TestFit](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals), read) | The reasons |
| Rules kept apart from plans | Finch: three kinds only, for minimum area, passage width and room width, set on each project ([Finch docs](https://docs.finch3d.com/docs/compliance/graph-rules), read) | Author, source, number of people, sharing |
| One rule that checks and lays out | BIM-kit, last changed July 2021 ([code](https://github.com/vjirgale/bimkit), read) | Source, status, version, exceptions, tests |
| An open standard to adopt | IDS, the building industry's format for checking model data. Its manual says geometry checks and calculated values "are not possible" ([IDS manual](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md), read) | Measuring, counting and "next to" |

So Stroom should not build another flat generator. That field is crowded, and Chaos bought Finch this month ([AEC Magazine](https://aecmag.com/cad/chaos-acquires-finch-to-expand-into-ai-driven-architectural-design/), read). What is left is a readable set of rules with a name and a source on each, which one architect hands to another and which can answer "why is this wall here?" Two limits apply. We used no product ourselves. And Finch's public switch sits in an expert plug-in, under a heading marked Enterprise; we did not find who uses it, how many plans the library holds or on what terms.

## The format: one card per rule, with nothing left to guess

**Write a small format of Stroom's own, as plain data and never as code.** No existing format does the whole job. Data is also safer, because a stranger's pack then cannot run anything, and Stroom's security settings block code in packs anyway.

### One worked example

The closest published match to your bathroom example is an Ohio rule for licensed mental health homes: "At least one toilet and one lavatory shall be provided for each six household members" ([OAC 5122-30-14](https://codes.ohio.gov/ohio-administrative-code/rule-5122-30-14), read). As a card it looks like this.

| The card asks | This rule's answer |
|---|---|
| Permanent name | `bath.basins` (never changes, so changes and waivers stay attached to it) |
| In plain words | Enough basins for the people sharing the home |
| Where it applies | Bathrooms in a licensed shared home in Ohio. Not a family home |
| What it must know first | How many people share |
| What is measured, and across what | Number of basins, in total, across the whole home |
| The limit | At least 1 for every 6 people. Part of a six counts as a full six (our reading; the rule does not say) |
| Strength | Requirement |
| May others change it? | Yes, and the original stays visible |
| Why | The rule gives no reason, and the card says so |
| Exception | Existing licensed homes, while their bathroom count does not fall. Stroom cannot see the past, so it asks |
| Source and status | OAC 5122-30-14 (O). Read at source, not yet reviewed by an architect |

A second architect wants more basins and adds a card of their own, a **house rule**: 1 basin when one person uses it at a time, 2 basins when two use it at the same time. Its source line reads "author's own judgement, no published source". Both rules then run on the same test drawings. The home has one bathroom.

| Test drawing | Published rule | House rule |
|---|---|---|
| 4 share, 1 at a time, 1 basin | Met: has 1, needs 1 | Met: has 1, asks for 1 |
| 4 share, 2 at the same time, 1 basin | Met: has 1, needs 1 | **Not met:** has 1, asks for 2 |
| 7 share, 1 at a time, 1 basin | **Not met:** has 1, needs 2 | Met: has 1, asks for 1 |
| 4 share, 3 at the same time, 1 basin | Met: has 1, needs 1 | **Could not check:** the author's table stops at 2 |
| 4 share, 2 at the same time, no basin drawn | **Not met:** has 0, needs 1 | **Not met:** has 0, asks for 2 |
| 1 basin, neither number given | **Could not check:** how many share it is missing | **Could not check:** how many at the same time is missing |
| A kitchen with a sink | Does not apply | Does not apply |

This exact card has not been run. A simpler one, "one basin for every 2 people", was run on Stroom's sample bathroom. It said nothing at 2 people, "have 1, need 2" at 4 people, and "unknown" when no number was given ([code notes](../research_notes/Shareable%20architect%20rule%20packs/08_attachment_map.md), tested).

### Four results, because a silent pass is the real danger

Every rule must answer **met, not met, could not check, or does not apply**. "Could not check" always names what is missing. Our notes disagreed here: two proposed three results and two proposed four. I prefer four, because "this rule is not about your room" and "I am missing a fact" call for different actions.

Existing tools fail exactly here. We wrote a basin rule in IDS, and a room with no people count was left out without a word. In a second standard, SHACL, a room with no basins at all passed, because of a slip in how we wrote the rule that the tool never pointed out ([format notes](../research_notes/Shareable%20architect%20rule%20packs/01_aec_rule_formats.md), tested on a few made-up rooms). A small rule library, json-logic-js, answered "true" about a basin count it did not have ([library notes](../research_notes/Shareable%20architect%20rule%20packs/02_software_rule_packs_and_libraries.md), tested). Each of these can become the false green tick that Stroom's rules forbid.

Strength is a separate matter. An unmet *requirement* is reported, and Stroom's suggestions avoid breaking it when that pack is switched on. A *preference* only changes the order of suggestions and is never counted as a fault. Neither blocks the person drawing. How to weigh one preference against another is unsolved in the building formats we studied, so let the author simply rank them.

### Sources, versions and copies

The source belongs on every number, not on the pack. Each number carries a status: *recalled, to verify*; *read at source*; *verified by a named person on a date*; or *withdrawn*. **A pack must not be able to mark itself verified.** In Stroom today only 1 of 65 rules is marked verified, and 39 say "recalled, to verify" ([code notes](../research_notes/Shareable%20architect%20rule%20packs/08_attachment_map.md), tested).

A published version is frozen. A wording fix is a small release. A new rule that starts switched off is a middle one. **Any changed number, or anything that could turn a pass into a fail, is a major one.** This combines the advice of the IDS standard ([IDS](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/ids-metadata.md), read) with the policy of ESLint, a widely shared rule set for programmers ([ESLint](https://github.com/eslint/eslint/blob/main/README.md#semantic-versioning-policy), read).

The project keeps its own copy of the version it used, so an old drawing never changes its verdict on its own. When a new version appears, Stroom shows which rules changed and which rooms are affected, and waits for a tap. A pack its author withdraws is flagged, never deleted.

### Changes, exceptions and waivers are three different things

| | Who makes it | Reach | What must be recorded |
|---|---|---|---|
| **Exception** | The author, inside the pack | Every project using it | Which rule it replaces, when, and why |
| **Change** | The second architect | This project | Both numbers, side by side, and a reason |
| **Waiver** | The second architect | One rule in one room | A reason. It has its own count, never looks like a pass, and is flagged when no longer needed |

All three attach to the rule's permanent name, not to its place in a list. PlanX, used by UK planning authorities, adds something worth copying: the author marks which parts others may edit and which they must fill in ([PlanX code](https://github.com/theopensystemslab/planx-new/blob/main/apps/editor.planx.uk/src/ui/editor/TemplatedNodeConfiguration.tsx), read).

### Waivers go back to the author

This is part of the format, not a later extra (owner's decision, 24 December 2026). When an architect switches a rule off, changes its number or judges a test room differently, Stroom keeps the reason and offers to send it to the rule's author. Nothing is sent without a tap, and the notes hold the rule, the change, the reason and a name the sender types. They hold no drawing. The author sees the reasons listed under each rule. When several people switch off the same rule, the author is told that it may be wrong or too broad, and decides whether to publish a new version.

### When two packs disagree

Show both answers. Do not average them, and do not let the last one loaded win. One rule replaces another only when a person says so. A table where two rows fit the same case is refused when the pack is opened. Geometry that cannot exist, such as a piece inside a wall, stays outside packs, so no pack can switch it off.

Measuring methods are the trap. Ohio's housing funder asks for 950 square feet for a 3-bed measured gross ([OHFA](https://ohiohome.org/ppd/documents/2027-DAS-Final.pdf), read). New York's asks for 850 to 950 measured net, leaving out shafts ([HPD](https://www.nyc.gov/assets/hpd/downloads/pdfs/services/hpd-design-guidelines-for-new-construction-2026.pdf), read). These are different quantities. A card about area must say how the area is measured, and Stroom must refuse to compare two that differ.

### How far a simple card goes

We read 40 published rules. A bare "value, unit, minimum" would hold perhaps a third of them, by the researcher's own estimate ([housing notes](../research_notes/Shareable%20architect%20rule%20packs/06_published_housing_systems.md)). The rest need counts across a home or building, "any one of these arrangements", or a trade between rooms. Some, such as "make the most of the best views", should stay as notes that Stroom shows and never scores.

The first version therefore needs one measure, one comparison, one table by number of people, and a choice of room or whole drawing. A whole drawing stands in for one home until Stroom can tell homes apart. Alternatives and building-wide shares come second. **The first version needs no new library.** When a rule first needs real arithmetic, the best candidate is [`@marcbachmann/cel-js`](https://www.npmjs.com/package/@marcbachmann/cel-js), a small rule calculator that ran under Stroom's security settings and refused to answer when a fact was missing (tested in Chrome 159). Its main risk is that one person maintains it.

## The first architect draws a room; the second judges it before trusting it

### Teaching a rule

Few architects will write rules in a programmer's tool. In a Belgian survey with 572 usable replies, 51.5% had never heard the term "parametric modelling" ([Stals and others](https://orbi.uliege.be/bitstream/2268/267716/1/AEDM_FINAL_orib.pdf), search only). Of 2,002 shared Grasshopper models, 48% had no groups, notes or named inputs to help the next reader ([Davis](https://www.danieldavis.com/quantitatively-analysing-parametric-models/), search only). The route that fits the evidence best mixes a drawing, a sentence and a small table.

The first architect draws a bathroom they are proud of, tags it and says how many people share it and how many use it at the same time. Stroom lists what it measured, with nothing ticked, because a drawing cannot say which dimensions were intended. The architect ticks what matters and completes a sentence with blanks: "When [2] people use it [at the same time], it has at least [2] [basins]." Anything that varies with people goes in a table. They add a reason and a source, or the card says "no reason given".

Then comes the step that matters most. Stroom draws rooms just inside and just outside the limit and asks, "Would you accept this?" Agreement saves the room as a test. Disagreement means the rule is wrong, and it gets fixed there and then. Reading alone is a weak check: programmers judging written statements about code recognised only 49% of the wrong ones ([2026 study](https://arxiv.org/pdf/2607.08885), read; about code, not design).

AI can later draft cards from an office handbook, never approve them. On building codes, the best single method we could read scored 71% on a measure of likeness to one expert's version ([Fuchs and others](https://arxiv.org/pdf/2407.21060), read). A later paper reports up to 77% ([Wu and others](https://www.sciencedirect.com/science/article/pii/S0926580526005364), search only). Neither figure says what share of the rules was right, and nobody we found reports that.

### Using someone else's rules

The second architect reads the pack's front card, then judges a few rooms **before** seeing the pack's verdict, so that they do not simply nod along. In one study, explanations raised medical students' accuracy by 6 points when an AI was right and lowered it by 5 when it was wrong ([Khanna and others](https://arxiv.org/pdf/2512.08424), read in part). Next they preview the pack on their own plan. It might say: "4 bathrooms found. 3 can be checked. 1 has no number of people." Nothing in the plan changes.

Once added, the pack is advice with its own switch and its own count. Each finding shows what was asked, what was measured, whose rule it is and which version. The second architect can change a number, waive a rule in one room, or accept what is already drawn and hear only about new problems. Keep findings few. In hospitals, average override rates for drug alerts ran from 46% to 96% across 23 studies ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC7400042/), search only).

**Build the second architect's side first**, with one pack written by hand. It tests whether shared rules are useful at all before any authoring screens exist.

## The first pack: 14 bathroom rules whose sources disagree

The proposed pack is "Bathroom for N people". It has three rules that suit every home (Ohio's basic fixtures, clear space at toilet and basin, shower size), nine more in three profiles that count differently, and two optional extras for accessibility and a window. All 14 were read at source and are listed in Appendix A. Take five people in a 3-bed flat on one floor:

| Source (all read) | It counts | What it asks for |
|---|---|---|
| [Ohio residential code](https://codes.ohio.gov/ohio-administrative-code/rule-4101:8-3-01) | homes | One toilet, one basin, one bath or shower |
| [Ohio housing funder, 2027](https://ohiohome.org/ppd/documents/2027-DAS-Final.pdf) | bedrooms | 1.5 bathrooms |
| [New York City housing funder, 2026](https://www.nyc.gov/assets/hpd/downloads/pdfs/services/hpd-design-guidelines-for-new-construction-2026.pdf) | bedrooms | One bathroom, plus a second or a half bath |
| [London, 2023](https://www.london.gov.uk/sites/default/files/2023-06/Housing%20design%20standards%20LPG.pdf) | bed spaces | At least two toilets ("should") |
| [England, wheelchair homes only](https://assets.publishing.service.gov.uk/media/5a7f8a82ed915d74e622b17b/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf) | bed spaces | A bathroom, plus a separate toilet or second bathroom |
| [Ohio, licensed mental health homes only](https://codes.ohio.gov/ohio-administrative-code/rule-5122-30-14) | residents | One toilet and one basin per six; one bath or shower per eight |

Stroom should show these side by side and never blend them into one verdict. Even "people" is not one fact. A 12 m² bedroom sleeps two under [England's space standard](https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard), where two need 11.5 m², and one under its wheelchair guidance, where two need 12.5 m² (both read).

**"For 4 people" hides two questions** (owner's point, 24 December 2026). How many people share a bathroom, and how many can use it at the same time, are different. Seven or ten people can share one basin, one toilet and a shower if they take turns; the same room may still suit only one or two at once. The published rules we read count people sharing, such as Ohio's one toilet and one basin for each six people in a licensed shared home. We found none that counts people at the same time. The second basin in your example is about the same time, which may be why no source asks for it. So a card must say which number it means, one is never worked out from the other, and pieces drawn never become "this bathroom is for N people".

**Your example, "4 people need 2 basins and a separate toilet", is half supported.** England's wheelchair guidance asks for two toilets in separate rooms from four bed spaces. No source we read asks for a second basin in a private home because of the number of people. Even the licensed-home rule stays at one basin until the seventh person.

These sources also count people **across the home**, while your example puts the number on one bathroom. Both are useful, but they are different facts. Until Stroom can tell which rooms make up one home, a number on a bathroom gives the right answer only when that is the home's only bathroom, or when the author's rule really is about that room. "Bathrooms back onto the core" has no source here either. London and [New South Wales](https://www.planning.nsw.gov.au/sites/default/files/2023-03/apartment-design-guide-part-4-designing-the-building.pdf) both prefer bathrooms with windows (read), so that too is an architect's own preference.

Licences differ. England's documents may be reused under the Open Government Licence (read), which makes them the safest first public pack. No reuse licence was found in the Ohio, New York or London funding and design guides, so state the number in your own words and link to the page. The clear-space figures were taken from drawings, and an architect should confirm them before they go live.

## Bathroom layouts are one fix away; whole perimeters are not

A layout card holds a name, the pieces in order along the walls, which piece may grow, the range of room sizes it was designed for, and the author's rank. Like a rule, it carries example rooms that must work. That matters more than it sounds. In our test, the common 5 by 8 ft bathroom had **no** valid layout, because the test pack asked for 24 inches clear along the whole tub. At 12 inches it worked ([method notes](../research_notes/Shareable%20architect%20rule%20packs/04_layout_methods.md), tested). A pack that rejects its own good examples should not open.

| Piece of the job | State | Evidence |
|---|---|---|
| Try every arrangement of a bathroom | **Ready** for 3 to 5 pieces | Best three found in 10 ms for 4 pieces and 184 ms for 5. Tested in plain JavaScript on one 2.1 GHz server processor, outside a browser, not on a phone |
| Offer it as one tap, undo it as one step | **Ready** | Previewed, made and undone in Stroom's own engine (tested) |
| Keep up on a tower floor | **Ready if each room is scored alone** | About 720 tries a second alone, 6 a second against the whole floor. Tested in a browser on a 4-core 2.1 GHz machine |
| Know that it fits | **Not ready** | All 14 "clean" bathrooms in one tower room stood partly inside a thick wall, and Stroom said nothing (tested) |
| Choose the best | **Needs the author's rank** | Those 14 had the same score (tested) |
| Say why nothing fits | **Method works** on small rooms | It named the rule or pieces in conflict in 5 ms or less, on 3 rooms (tested) |
| Stretch a whole home | **Unproven** | See below |
| Spread homes round a perimeter | **Early test only** | See below |

For whole homes, the newest paper bends a saved plan to a new outline and scores 0.88 out of 1, but that measures likeness to the old plan, not quality. No designers were asked. The method gives all leftover space to the living room, which the authors say can hide faults ([2026 paper](https://arxiv.org/pdf/2612.00528), read). The safer design is **several variants of each home, each with its own size range**. Stroom picks the variant that fits, stretches it within its range and reports any room pushed too far.

For the perimeter, our test placed three home types round a plain rectangle. "2-beds sit between 3-beds" became a tiny table of which neighbours cost more, and a 400 ft perimeter took 92 ms. The result alternated all the way round. But the test had no core, no corridor and one depth, and it did not check where the loop closes. The closest published method, FloorOpt, handles cores, corridors and awkward outlines. It has no rules for neighbours or corners, gives no overall run time, and uses integer programming, a heavier general-purpose method, for mixed home types in its normal route ([FloorOpt](https://arxiv.org/pdf/2612.15330), read).

FloorOpt also carries a warning for any system: only 17 of its 106 homes gave every bedroom a private route to a bathroom, because nobody had written that rule down. Stroom's tower shows the same gap. Its two mirrored homes look alike, yet one has a bathroom backing onto the pipe riser and its twin has one backing onto a lift (tested). A placement rule would catch that.

## Start with files that stay private until published

| | Open and free | Paid marketplace | Inside one firm |
|---|---|---|---|
| Fits "one architect helps another" | Best | Good in principle | Only within one office |
| Why an architect would join | Reputation, teaching, a sponsor | Income, probably small | It is their job |
| Protection from copying | Little | Weak: buyers can restate the rules | Strongest, as a trade secret |
| Who pays Stroom | Nobody, or a sponsor | Buyers, through a cut | The firm, by subscription |
| Risk if a rule is wrong | Lowest | Highest | Contained in the firm |
| Work beyond the pack file | Small | Very large: payments, tax, refunds, reviews | Medium: accounts and permissions |
| How it usually fails | Uneven quality, tired volunteers | Too few buyers or sellers | Nobody keeps it up to date |
| Evidence of demand for planning rules | None found | None found | None found |

US copyright does not protect an idea, method or system ([17 USC 102(b)](https://www.law.cornell.edu/uscode/text/17/102), read). An author's wording and drawings can be protected, but the bare rule cannot, so a marketplace would be selling upkeep and trust more than exclusivity. Its rewards look thin: one large 3D-asset market has paid out $54.0 million to 7,882 creators, about $6,850 each over its whole life ([Superhive](https://superhivemarket.com/market-stats), search only; our arithmetic). The firm model has clearer buyers. TestFit's plan that lets a firm use its own unit types starts at $15,000 a year ([TestFit](https://www.testfit.io/pricing), read).

**Recommendation: make a pack a file, private by default, and have Stroom publish two or three open starter packs.** This tests open sharing and gives a firm a basic private library, with no accounts. When projects move online, add a firm library, the likeliest first income. Before any marketplace, try a sponsor who pays an architect once so that everyone can use the pack. Ohio already does this for house plans ([Housing Ohio](https://www.housingoh.org/download-the-plans), search only).

Four choices now keep every door open: record the author and the rights holder separately, since an employer often owns the work; give rules and layouts their own licences; keep price and access outside the pack; and keep a list of ancestors, so credit survives copying. Two doors do not reopen. An open licence cannot be withdrawn from people who already have the pack, and a trade secret ends once published. The publish screen should say both.

This is not legal advice. In Ohio an architect may seal only work they know directly and control, apart from registered consultants' work they have reviewed ([OAC 4703-3-07](https://codes.ohio.gov/ohio-administrative-code/rule-4703-3-07), read). A related rule lists factors the board may weigh when deciding who authored a design, including close similarity to another architect's layout. It is not a ban on reuse ([OAC 4703-3-10](https://codes.ohio.gov/ohio-administrative-code/rule-4703-3-10), read). So Stroom should record which rules the second architect accepted, changed or waived, and why. Selling packs in Europe raises the stakes, because new rules treat software sold from about 9 December 2026 as a product ([EU directive](https://eur-lex.europa.eu/eli/dir/2024/2853/oj/eng), search only). The April 2026 ruling for UpCodes, a site that republishes building codes, is preliminary, and we did not read it.

## Most of the plumbing exists; try seven things in this order

| What a pack needs | What Stroom has | What changes |
|---|---|---|
| Rules as data | Furniture clearances already work this way. Of 58 checks, 19 could be data now, 13 need one more fact, and 26 are impossible geometry that must stay in code | A small new file beside `src/rules.js`, which stays as it is |
| Number of people on a room | **Done for bathrooms** on the working branch (25 December 2026): the room tag keeps both numbers. It was ignored or deleted before | Other rooms: `src/analyze.js:413` and the room card (`src/app.js:2088`) |
| Advice that is off until asked for | Any rule Stroom does not know is already treated this way | The pack gets its own switch and count |
| "Why is this wall here?" | It already keeps the full record of each check | Show pack, author, source and version |
| A whole bathroom as one suggestion | A suggestion can already hold several pieces | Something to generate them |
| Corners, facade, core, which home | Missing. Worked out in a trial in under 1 ms a floor | A new pass along each wall |
| A pack kept with the project | Nowhere to put it | One copy in the project, with the version noted in the drawing's history so that two forks can use two versions |

Everything in that table was read or run in the code ([code notes](../research_notes/Shareable%20architect%20rule%20packs/08_attachment_map.md)). In the trial behind it, a small function read five room rules as data and raised the same checks, at the same level, as Stroom's own code on 10 of 10 plans: samples, altered samples and tower floors (tested). Sizes below are the researcher's estimates in lines of code, based on a throwaway prototype.

| # | Try | What it proves | Size | Done when | Stop or change course if |
|---|---|---|---|---|---|
| 1 | **The swap.** 3 to 5 housing architects write bathroom rules in the rule maker (`lab/rules/index.html`), use each other's, and send their reasons back | Architects can write rules and read a stranger's, and the reasons are worth having | First version made. It is one page, separate from the planner | Most finish 4 rules in 30 minutes alone, agree with the author on 7 of 8 test rooms or can say why not, nobody reads "could not check" as a pass, and each author gets at least one reason they would act on | They keep saying "it depends", or rewrite most of each other's rules |
| 2 | **"This bathroom is for 4 people."** Stroom's five room rules become data, and a room takes two numbers: people who share it, and people at the same time | Your example, from start to finish | The two numbers and four sourced rules are built, on the working branch only. Turning the five room rules into data is still to do | All tests pass, a typed number beats Stroom's estimate, no number says "could not check", and old projects open unchanged | Architects decide by bedrooms, not head count. Then use bedrooms |
| 3 | **Two rival packs.** Ohio's and New York's housing funders on one 3-bed flat | The format survives real disagreement | Small, mostly data; not estimated | Both answers show with their sources, New York's trade of bedroom area for living area can be written, and area rules say "could not check" until Stroom measures area their way | Most rules need arithmetic. Then add the library |
| 4 | **A pack that travels.** Open, save, pin a version, change a rule | The same drawing gives the same answer later, with the author named | Medium, about 120 lines | It is stored once, undo removes it, and a tampered file is refused | People always want the newest version. Then design the offer to update |
| 5 | **"Lay out this bathroom."** Needs 2; the wall fault is fixed | One architect's layout fills another's room | Medium, about 200 lines | Up to three visibly different layouts within a second, none inside a wall, and a plain reason when nothing fits | Fewer than half of ten real bathrooms get an offer worth keeping |
| 6 | **What is on each side of a wall** | Placement rules can be stated and checked | Small, about 80 lines | The tower floor shows two homes, its corners, and the riser and lift difference | Homes cannot be told apart. Then ask for a corridor tag |
| 7 | **The tower's homes on a second building.** Needs 5 and 6 | Your big idea | Large, 300 lines or more | Data redraws today's floor, then places homes on a new outline as ghosts, and what does not fit is left empty and explained | The new floor needs hand-set positions. Then it is a drawing, not a system |

**Ship number 2 first, and run number 1 alongside it.** The swap was planned on paper. The owner asked for something the architects can use, so it now has a page of its own. After number 4, repeat the swap inside Stroom with two real architects. Before number 5, spend an hour stretching a plan in Finch's free edition, which appears to allow it, and look inside its public library.

### Faults found in Stroom that matter here

**Fixed on 24 December 2026: furniture inside walls.** The check treated walls as having no thickness, so the sample's 60-inch tub sat in a bathroom 55.5 inches wide and nothing was said. Furniture now stops exactly on the wall's face, however it is moved, and the check measures the true size of the piece against the wall as drawn (`src/solid.js`, `src/field.js`). Old drawings open as they were, with any piece in a wall shown in red. The sample bathroom is 6 inches wider so that its tub fits.

Room area is measured to the middle of the walls, while the room card says "inside the walls" (`src/app.js:2088`). Sample Bedroom 1 shows 150 square feet but has 139.5, so a bedroom that Stroom counts at 70 to 75 square feet may be under the 70 minimum inside its walls and still pass (`src/analyze.js:613`). The more exact measure is not a ready replacement, because on the curved tower floor it leaks into neighbouring rooms (`src/spaces.js:38`).

Smaller ones: clearances round up to 6 inches, so 21 is tested as 24 (`src/rules.js:102`); two rooms with the same name share one check record (`src/analyze.js:612`); suggestions switch off on every tower level measured (`src/app.js:650`); and the tub clearance cites a figure that, in Ohio's version, shows a different distance (`src/rules.js:16`).

## Your decisions, and what would prove this wrong

**Decided by the owner on 24 December 2026:**

| Decision | Answer |
|---|---|
| Is "people" said of a bathroom or of a home? | The bathroom first. Homes come with number 6 |
| Which people? | Two numbers, never one: how many **share** the bathroom, and how many can use it **at the same time**. Neither is worked out from the pieces drawn |
| What connects the two numbers? | The clock: people who share it × minutes each, against how long the busy time lasts. 10 × 15 = 150 minutes in a 120-minute morning needs at least 2 at the same time. The 15 minutes are split by piece (toilet, basin, shower or bath), so the clock also says which piece runs out first: at 10 minutes each, one shower takes 12 people in that morning, and a 13th needs another. The architect types the minutes and decides (25 December 2026) |
| Do waivers go back to the author? | Yes, as part of the format |
| How do the architects take part? | Through an interface, not on paper. The owner can bring 3 to 5, and may ask on LinkedIn |
| May furniture stand inside a wall? | Never. It may touch the face of the wall and go no further, unless the person deliberately makes it their own exception |

**Still open:**

| Decision | My suggestion |
|---|---|
| Where does this sit in `docs/PLAN.md`? The plan parks new ideas and takes one step at a time | Run the swap now. Build number 2 with step 3, "Why is this wall here?", since both show sources |
| Which sources go in the first public pack? | The Ohio code basics and England's openly licensed rules. Use the two US funders to test the format |
| How does sharing start? | Files, private by default, with open starter packs |
| Who may mark a rule "verified"? | You, or a named reviewer, with a date |
| Which architects join the swap? | At least two who do not use Grasshopper or Dynamo |

If you agree to a format of Stroom's own, record that choice in `docs/reuse.md`, with the formats and libraries turned down here.

**What could make this wrong.** The biggest risk is demand. We found no study of one architect using another's rules, and no market for planning rules. The second is that the value may sit in the layouts. If architects cannot fill in the blanks because "it depends", put layouts first, which moves Stroom closer to Finch. The third is timing. Finch already has a public plan library, and Autodesk has announced a library of saved apartments ([Autodesk](https://blogs.autodesk.com/forma/2026/10/14/what-autodesk-forma-announced-au-2026/), search only). Either could add authors and sources.

**What was not verified.** Most studies of how architects write and trust rules were seen only in search summaries. Speeds came from single server-type machines, never a phone or a slow laptop. Only the five room rules were proven as data; the other checks were sorted by reading. The Ohio residential code page dates from 2019, and nobody checked for a replacement. Nothing here has been shown to a practising architect.

## Conclusion

The idea gets stronger when the pack admits what it does not know. Published standards disagree, count different things and never ask for that second basin, so a pack that pretended to hold *the* rules would be wrong on its first page. A pack that says "this is Ohio's number, this is mine, and this one I could not check" gives the second architect something to argue with. That is how a system passes between professionals, and it is Stroom's own thesis applied to rules: every rule knows why it is what it is.

Sending waivers back is what keeps such a pack alive. If several architects waive the same rule and say why, its author learns that the rule is wrong or too broad, and the pack gets better with each building it meets.

## Appendix A: the 14 rules of the first pack

All were read at source. Page numbers and exact wording are in the [housing notes](../research_notes/Shareable%20architect%20rule%20packs/06_published_housing_systems.md). "Preference" means the source calls it best practice.

| Profile | Rule in plain words | Source |
|---|---|---|
| Every home | A toilet, a basin, and a bath or shower | Ohio residential code 306.1 |
| Every home | Toilet centre 15 in from a wall or tub; 21 in clear in front of toilet and basin | Ohio residential code 307.1, from a drawing |
| Every home | Shower at least 30 x 30 in, with 24 in clear at its opening | Ohio residential code 307.1, from a drawing |
| US, by bedrooms | 3 bedrooms: 1.5 bathrooms. 4 or more: 2 full bathrooms | Ohio housing funder N2.4.1 |
| US, by bedrooms | 3 or 4 bedrooms: one bathroom plus a second or half bath | New York housing funder 4.7.6, 4.8.6 |
| US, by bedrooms | Multi-storey townhome: a toilet room a visitor can use on the accessible floor | Ohio housing funder N2.4.2 |
| Home, by people | 5 or more people, or 2 or more storeys: at least two toilets | London C2.12 |
| Home, by people | Wheelchair home for 4 or more: two toilets in separate rooms | England, Approved Document M 3.36b |
| Home, by people | 6 or more people: an extra bathroom or shower room. Preference | London C2.10 |
| Home, by people | A toilet on every floor with a bedroom. Preference | London C2.9 |
| Licensed shared home | 1 toilet and 1 basin per 6 people; 1 bath or shower per 8 | OAC 5122-30-14 (O) |
| Licensed shared home | Nobody reaches the bathroom through another bedroom or bathroom | OAC 5122-30-14 (O) |
| Extra: accessibility | A 30 x 48 in space stays clear outside the door's swing | [US Fair Housing Act Design Manual](https://www.huduser.gov/portal/sites/default/files/publications/pdf/fairhousing/fairch7.pdf), p. 7.39 |
| Extra: placement | The bathroom has a window that opens. Preference | London C4.8 |

## Appendix B: the worked example as data, for whoever builds it

A draft that combines four sketches from the notes. It has not been run in this form.

```json
{ "id": "bath.basins",
  "says": "Enough basins for the people sharing the home",
  "applies": { "use": "Bath", "homeType": "licensed shared home" },
  "needs": ["people"],
  "measure": "count:basin", "across": "home",
  "atLeast": { "each": 6, "of": "people", "round": "up" },
  "strength": "requirement", "mayChange": true,
  "why": null,
  "exceptions": [{ "when": "existing licensed home, bathroom count not reduced", "check": "ask" }],
  "source": { "clause": "OAC 5122-30-14 (O)", "status": "read at source",
              "url": "https://codes.ohio.gov/ohio-administrative-code/rule-5122-30-14" },
  "tests": [ { "people": 4, "basins": 1, "expect": "met" },
             { "people": 7, "basins": 1, "expect": "not met" },
             { "basins": 1, "expect": "could not check: people" } ] }

{ "id": "house.basins",
  "applies": { "use": "Bath" }, "needs": ["peopleAtTheSameTime"],
  "measure": "count:basin", "across": "home",
  "atLeast": { "table": [ { "peopleAtTheSameTime": [1, 1], "is": 1 }, { "peopleAtTheSameTime": [2, 2], "is": 2 } ] },
  "strength": "requirement", "mayChange": true,
  "source": { "clause": null, "status": "author's own judgement, no published source" } }
```
