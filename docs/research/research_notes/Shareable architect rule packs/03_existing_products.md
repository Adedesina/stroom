# Existing products: does something already do this?

Research date: 2026-12-23. Main claims checked at the source on 2026-12-24.

**Read this first: how strong the evidence is.** Most of this file comes from about 70 web searches, so most findings are
**search extracts**: quotes and summaries the search tool returned from the linked page. On 2026-12-24 the claims that carry the most
weight were checked by opening the pages of Finch, TestFit (public site), Hypar and AEC Magazine. Those findings are marked **read**.
Everything without "read" is still an extract; check its wording before quoting it. "Exact page to verify" means one search returned
several pages and it was unclear which held the line. TestFit's help centre now needs a login and was not read. No product was used
or tested.

Labels on each finding:
- **[V]** search extract from the vendor's own page. A vendor claim, even when it is a help article.
- **[I]** search extract from an independent source: trade press, news, or a public register.
- **[U]** search extract of user reviews or forum posts.
- **[W]** weak: a directory, AI-tool list or affiliate-style review. Treat as a hint only.
- **[R]** recalled, not checked in this session.
- **read** (added to a label): the page was opened and read on 2026-12-24.

## Summary: does something already do this?

### Takeaway
Partly. **Finch** is the closest match: an architect draws a flat, sets how each wall may change length, saves it to a library, and
the software fits it to a new outline. **TestFit**, **Skema** and **Snaptrude** each solve one more piece. Finch also has a switch that
publishes a plan to its shared library "for everyone", so by its own documentation **one architect can already pass an adapting plan to
another firm** (not tested here).
What travels is a drawing with stretch marks. No product was found that shares the **rules** behind it, with an author and a source on each.

### Cited Findings

| Product | How knowledge gets in | Form it is stored in | How it meets a new outline | Shared beyond one firm? | Status, Dec 2026 |
|---|---|---|---|---|---|
| **Finch** | Draw or trace a flat, set each wall's stretch state, save. Enterprise: Finch sets it up with you | Plan template with stretch marks, tags, region | Checks each plan against the unit; stretches the ones that come close | **Yes, for plans**: a Grasshopper upload can be made public to everyone. Minimum-size rules are set per project | Bought by Chaos, Dec 2026 |
| **TestFit** | Unit editor; convert a solved building's units to a "kit of parts" | Named unit library, saved to cloud or locally (extract) | Dynamic units stretch; kit units keep their size; corner and end variants swap | Not found | Active (5.28 is the newest release seen) |
| **Skema** | Extract modules from past Revit projects | Design Catalog of units with BIM data and dimension limits | "Morphs" units: stretch, squeeze, angle | Not found; described as the firm's own IP | Active, seed round Mar 2026 |
| **Snaptrude** | Select any set of elements as a source layout | An instance copy, no layout library | Maps source walls to target walls, re-anchors contents | Team libraries inside a firm | Active |
| **Hypar** | Select a furnished room and save it to a library, or send rooms from Revit | A saved space: walls, furniture, doors, clearances | Suggests layouts by room name and size; contents adjust when resized | Personal and group libraries only. Version 1.0 had an open function-sharing model | Active, about 18 staff (estimate) |
| **Autodesk Forma** | Save a housing type as a template | Template in a Hub library | Dragged on to a site; filling a building from a library is announced, not shipped | Within a Hub | Active |
| **Informed Design** | Manufacturer sets parameters and block-built rules in Inventor | Versioned product with exposed parameters | Designer changes only what the rules allow | **Yes**, publicly or by shared folder | Active |
| **KOPE** | Manufacturer's rules encoded as a "rule book" | Rule-based configurator | Places products in the model automatically | **Yes**, KOPE Market | Active |
| **Higharc** | Builder's plans rebuilt as rooms, options and rules | Structured home model | Configured by lot, community, option | Sells its own 74 plans to builders | Active |
| **ARCHITEChTURES** | Numbers typed as design criteria; saved presets | Preset of areas and dimensions | Generates the building from the criteria | Not found | Active |

(Sources for each row are in the sections below.)

### Inferences
- The owner's idea splits into parts that exist separately. Stretching saved flats is solved, and publishing one to everyone is
  possible in Finch. Sharing **the rules**, with author and source, is the part nobody was found doing.
- Every shipping residential tool found stores **example layouts plus a few limits**, not a written rule language. Written rules
  appear mainly where a manufacturer controls a product.

### Gaps
- Closed help pages, in-app features and sales demos were not visible. "Not found" means not found in the search extracts or the pages read.

## What exactly is captured and reused?

### Takeaway
Four different things get captured: a **drawn plan with marks on its walls** (Finch), a **unit from past BIM work with dimension
limits** (Skema), **numbers only** (ARCHITEChTURES, qbiq), and **code or blocks written by an expert** (Hypar 1.0, Informed Design).

### Cited Findings

**Finch**
- A plan is saved from a unit or drawn from scratch, then named and tagged, with a region. A drawing can be placed behind the canvas to trace; Finch does not read walls from it. — [Finch docs, Manage the plan library](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library) [V, read]; [Finch docs, Plan editor](https://docs.finch3d.com/docs/plan-library/plan-editor) [V, read]
- Enterprise: "the Finch team sets it all up with you". — [Finch docs, Enterprise](https://docs.finch3d.com/account-and-organization/enterprise) [V, read]. An older page said Finch would load plans from .dwg, .pdf or .jpg for the firm; that page is gone, so treat it as unconfirmed.
- **Graph Rules** are kept apart from plans, and there are only three: minimum **area**, minimum **passage width**, minimum **room width**. Each targets a space type or a class such as "bedroom". They are set on the project and scored against every generated plan. — [Finch docs, Graph rules](https://docs.finch3d.com/docs/compliance/graph-rules) [V, read]; [Finch docs, Generate unit plan](https://docs.finch3d.com/docs/units/generate-unit-plan) [V, read]
- AEC Magazine singles out Finch's ability to "capture and reuse the intellectual property of architectural practices". — [AEC Magazine, 9 Dec 2026](https://aecmag.com/cad/chaos-acquires-finch-to-expand-into-ai-driven-architectural-design/) [I, read]

**TestFit**
- Default units are "dynamic": they stretch to fill the building. "Convert to a kit of parts" turns the units of the current result into an editable library, and a converted unit no longer stretches. — [TestFit help, Units Layer](https://support.testfit.io/knowledge/unit-editor) [V, extract; page now needs a login]
- The library can be named and saved to the cloud, then applied to later projects; a storage tutorial also shows "save locally". — [TestFit help](https://support.testfit.io/knowledge/unit-editor) [V, extract; page now needs a login]; [TestFit help, storage](https://support.testfit.io/knowledge/can-testfit-accomplish-storage-units) [V, extract]
- "Build with your own unit types" is part of Site Solver, which covers unlimited users in one organisation. — [TestFit pricing](https://www.testfit.io/pricing) [V, read]

**Skema**
- Modules are isolated in the BIM software and extracted as "unitized design elements". — [Skema blog](https://www.skema.ai/blog/supercharging-hospitality-design-rapid-prototyping-with-skemas-design-catalogs) [V]
- AEC Magazine calls it a "knowledge reuse engine". — [AEC Magazine](https://aecmag.com/concept-design/skema-beta-design-automation/) [I]
- Catalogue items keep the source model's BIM standards. — [Skema blog](https://www.skema.ai/blog/ai-pickleball-and-design-catalogs-your-burning-questions-about-skema) [V]

**Hypar**
- Version 1 stored knowledge as **functions**. The public HyparSpace repository splits them into zone-planning functions (building shape in, spaces out) and layout functions (spaces in, furniture out). — [GitHub, HyparSpace](https://github.com/hypar-io/HyparSpace) [V]
- Version 2: select a room and add it to a personal, group or named library. A saved space holds its walls, furniture, doors and clearances, and can be anything up to "a nested multi-room suite". Libraries are a paid feature, and each item shows who added it. — [Hypar docs, Furnish](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./furnish-and-equipment-including-using-your-own-standards) [V, read]
- Rooms sent from Revit become "flexible blocks whose contents adapt when you reshape them". Floors and non-furniture families do not come across. — [Hypar docs, Work with Revit](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./work-with-revit) [V, read]

**Snaptrude**
- "Smart Layouts" adapt one furnished room to other spaces. Since release 3.52.1 any selected elements can be the source. — [Release 3.52.1](https://www.snaptrude.com/product-releases/3-52-1) [V]
- Firms can upload their own room-size standards; without them the AI falls back on published benchmarks. — [Snaptrude for firms](https://www.snaptrude.com/for-firms) [V; exact page to verify]

**Autodesk**
- Forma: a housing type can be saved as a template to your library and Hub, then added in bulk. — [Autodesk tutorial](https://www.autodesk.com/learn/ondemand/tutorial/creating-housing-units) [V]
- Announced at AU 2026 (October): a saved library of preferred apartment types **will** populate a building directly in Forma Building Design. Future tense, no date found. — [Autodesk Forma blog](https://blogs.autodesk.com/forma/2026/10/14/what-autodesk-forma-announced-au-2026/) [V]; [PLM Advisors](https://plmadvisors.com/tools/plm-news/what-was-announced-for-autodesk-forma-s-design-solutions-at-au-2026-zj944) [I]
- Its separate Building Layout Explorer is described by Autodesk as early research, not something to rely on. — [Autodesk Forma blog](https://blogs.autodesk.com/forma/2026/10/14/what-autodesk-forma-announced-au-2026/) [V]
- AEC Magazine's report from the same event covers Building Layout Explorer but **does not mention the apartment library**, so that plan rests on Autodesk's own post. Autodesk's chief executive said firms can opt out of Layout Explorer because it might "leak somebody's proprietary IP into how floor plan layouts are done". — [AEC Magazine, 16 Oct 2026](https://aecmag.com/ai/autodesks-most-ambitious-ai-play-yet/) [I, read]
- Revit Generative Design still exists. The 2026 help says the Workspace Layout sample study was removed. — [Revit 2026 help](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-GDiR/files/GUID-CCDB54F7-B116-48D4-A91D-BEBBBA52AED5.htm) [V]

**Manufacturer rule tools**
- Informed Design: rules are built from visual blocks (on Google Blockly), and the author picks which parameters the designer sees. — [Autodesk course](https://www.autodesk.com/learn/ondemand/curated/product-definition-with-informed-design/5CUvUzQ8vaGsI9kjGwM4qt) [V]; [Autodesk community article](https://forums.autodesk.com/t5/informed-design-knowledge-center/the-anatomy-of-an-inventor-configurator-for-autodesk-informed/ta-p/13341121) [V]
- KOPE: digital products carry "rule books" that define allowed configurations. — [KOPE blog](https://www.kope.ai/resources/blog/our-vision-at-kope-in-3-parts-part-2) [V; exact page to verify]. One directory says the engine is rule-based, not machine learning. — [DataDrivenAEC](https://datadrivenaec.com/tools/kope) [W]

**Others**
- Higharc: options, adjacent conditions and business rules sit in one home model; window and door placement comes from procedural logic tied to the builder's specifications. — [Higharc Studio](https://www.higharc.com/product/studio) [V]; [AEC Magazine](https://aecmag.com/features/higharc-pushes-buildings-as-data-thinking-into-new-areas/) [I]
- ARCHITEChTURES: criteria are minimum and maximum room areas and minimum dimensions; users can save presets; enterprise clients can have their unit types digitised by the company. — [ARCHITEChTURES](https://architechtures.com/en) [V]
- qbiq (offices): the vendor sets its engine up with a client's planning guidelines, adjacency rules and furniture standards. — [qbiq](https://www.qbiq.ai/solutions/landlords) [V]
- Laiout (offices): rules for programme, adjacency, density and clearance, plus a custom furniture library. — [aec+tech](https://www.aecplustech.com/tools/laiout) [W]
- Swapp: now sells "Frank", an AI for documentation inside Revit and Archicad that learns from a firm's finished projects. It is no longer a planning-rule tool. — [Swapp FAQ](https://swapp.ai/faq/) [V]
- WikiHouse: an open block library on a 600 mm grid, with free design files. The knowledge is in the parts and a written guide, not in rules software applies. — [WikiHouse blocks](https://www.wikihouse.cc/blocks) [V]

### Inferences
- Finch keeps **plans** and **rules** in separate places. That supports the brief's split between requirements and adapting layouts.
- For firm-wide libraries, Finch, qbiq and ARCHITEChTURES all offer to set the knowledge up **with or for** the customer. This suggests
  that authoring is slow or hard, though no vendor says so.

### Gaps
- No public file format was seen for Finch, TestFit or Skema libraries.
- Hypar's public code may show how it stores a room layout. Permission to attach that repository was refused in this session, so it was not read.
- **Dropped:** Maket (one comparison lists its rule awareness as "None stated", [Arch2O](https://www.arch2o.com/ai-floor-plan-generators-compared-maket-vs-architechtures-vs-hypar/) [W]); Arcol (no unit-library feature found, [Architosh](https://architosh.com/2026/01/a-new-center-of-gravity-arcol-is-rebuilding-architectural-authoring/) [I]); Digital Blue Foam (vendor-supplied typologies, [DBF](https://digitalbluefoam.com/feature-main-cat/ai-generative-design) [V]).
- One search for Giraffe, Parafin, Kreo and Blocktype found nothing usable, so they were **not assessed**.

## Which fit saved plans to a new perimeter, and how is "stretch, fixed, swap" marked?

### Takeaway
Finch marks **wall lengths**, Skema marks **dimensions**, TestFit marks **whole units** and offers **variants by position**, and Snaptrude asks
for no marks and infers them from which wall things touch. No product was found that combines all three ideas.

### Cited Findings
- **Finch: three states per wall.** Click a wall's button to cycle: **Stretchable** (the default, may lengthen or shorten), **Fixed length** (stays as drawn), **Extendable** (may lengthen but not shrink). The state controls the wall's **length**, not its position. — [Finch docs, Manage the plan library](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library) [V, read]
- **Finch: stretch preview.** The author drags the plan's outline to check the result before saving. — [Finch docs, Manage the plan library](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library) [V, read]
- **Finch: three fit results, three buttons.** Fits as it is: **Assign plan** places it unchanged. Fits once stretched: **Adapt to unit** rotates and stretches it. Does not fit: **Open** places the original for hand editing. — [Finch docs, Assign a plan](https://docs.finch3d.com/docs/units/assign-a-plan-to-a-unit) [V, read]
- **Finch: scores.** Generated results are graded on Adaptivity (how much each space changed), Graph Rules, Daylight and Collisions. A plan's Adaptivity and Graph Rules scores come mainly from its **three worst spaces**, so one badly bent room is not averaged away. Spaces are coloured from red (low) to blue (high). — [Finch docs, score drawers](https://docs.finch3d.com/docs/schedules/schedules-elsewhere) [V, read]; [Finch docs, Generate unit plan](https://docs.finch3d.com/docs/units/generate-unit-plan) [V, read]
- **Finch: cut-off.** Results under 75% are hidden unless you lower the limit. — [Finch 101 course](https://docs.finch3d.com/courses/finch-101/finch-101-generating-unit-plans) [V, read]. This is in the course, not in the current reference page.
- **Finch: size and shape limits.** None are stated in the pages read. The Grasshopper route needs a closed **polyline**, so a curved outline cannot go in as a curve. The docs do not say whether adapting also mirrors a plan. — [Finch docs, Generate plans in Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/generate-plans-in-grasshopper) [V, read]; [Finch docs, Assign a plan](https://docs.finch3d.com/docs/units/assign-a-plan-to-a-unit) [V, read]
- **Skema: limits per dimension.** A demo sets a bathroom pod to a fixed size and gives other dimensions a minimum and maximum. — [Skema demo transcript](https://www.skema.ai/knowledge-center/v/supercharging-hospitality-design-discovering-why-skema-is-called-a-fast-forward-button-for-design) [V]
- **TestFit: variants by position.** In release 5.26 (October 2026), inside corners, outside corners and dead ends can "each carry up to three unit variants". "Only one side needs to be drawn because the solver mirrors the other." The solver places the best fit for the unit mix, and a right-click swap "holds through re-solves". — [TestFit 5.26](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals) [V, read]
- **Snaptrude: anchors are inferred.** Each interior wall ties to its nearest exterior wall and re-attaches to the matching wall. Doors and windows keep their distance from the nearest wall end. The door wall turns to face the corridor. — [Release 3.52.1](https://www.snaptrude.com/product-releases/3-52-1) [V]; [Smart Layouts help](https://help.snaptrude.com/en/articles/14058716-smart-layouts) [V, describes the older version in part]
- **Hypar: name and size decide what is offered.** Renaming a space "Exam Room" brings up related layouts, and a larger room brings larger ones. Suggestions come from Hypar's own layouts, your libraries and rooms already in the project. The user picks "Expand space" or "Fit to space". — [Hypar docs, AI features](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./use-ai-features) [V, read]
- **Hypar: resizing follows three simple rules.** Items on a wall stay on the wall, furniture in the middle stays centred, and associated furniture stays grouped. If it guesses wrong, the user groups the pieces and Hypar remembers. — [Hypar docs, Furnish](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./furnish-and-equipment-including-using-your-own-standards) [V, read]

### Inferences
- TestFit's choice is all-or-nothing per unit: it stretches or it is fixed. Finch and Skema are finer, and closer to how an
  architect thinks ("the bathroom stays, the living room gives").
- Finch's "Extendable" state covers most minimum-size cases without typing a number.

### Gaps
- Not found: how well Finch's stretching works on angled outlines, why a plan is judged "does not fit", or whether a plan can swap to another variant part-way through a stretch.

## Can plans or rules be shared between firms? Any open format, API or marketplace?

### Takeaway
**Corrected on 2026-12-24.** Finch does let a user publish an adapting plan to everyone, through its Grasshopper plug-in. It is the only
case found of one architect's layouts reaching another firm through the tool. Everywhere else, plans stay inside one account, group or
organisation. Sharing **with rules attached** was found only for **manufacturers' products**. Hypar tried an open marketplace of design
knowledge and later moved away from it.

### Cited Findings
- **Finch, public:** the Grasshopper upload has a "Public" setting, off by default: "Set it to true only to publish the template to the shared Finch library for everyone." It is described in a section marked Enterprise; whether lower plans can use it is unclear. — [Finch docs, Upload plans from Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper) [V, read]
- **What travels with a public plan:** outline, walls, which lines may not stretch, space names and classes, tags, programme and location. A plan read back shows library, name, tags, region, programme and measurement system. **No author, source or licence field is listed.** — [Finch docs, Upload plans from Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper) [V, read]; [Finch docs, Generate plans in Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/generate-plans-in-grasshopper) [V, read]
- **Updates:** uploading "always creates new templates and never updates one". — [Finch docs, Upload plans from Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper) [V, read]
- **Finch, inside a firm:** an organisation library is an Enterprise feature. Generating searches the public library, your own and your organisation's. — [Finch docs, Upload plans from Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper) [V, read]; [Finch docs, Generate plans in Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/generate-plans-in-grasshopper) [V, read]
- **TestFit:** nothing was found on sharing units outside one organisation. — [TestFit pricing](https://www.testfit.io/pricing) [V, read]
- **Hypar:** libraries are Personal or Group, and everyone in the group can add or delete items. No public library is described on the page. — [Hypar docs, Furnish](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./furnish-and-equipment-including-using-your-own-standards) [V, read]
- **Informed Design** products can be shared publicly and used by people outside the publisher's cloud account. Marking a version obsolete flags existing copies in projects and stops new ones. — [Autodesk help FAQ](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html) [V]
- **KOPE Market** is a supplier catalogue linking manufacturers with designers. — [KOPE](https://www.kope.ai/resources/blog/kope-market-the-indispensable-resource-for-off-site-supply-chains) [V]. No independent adoption figures were found.
- **PRiSM** (London, 2019, revised 2020) was free, open source and combined London's spatial rules with manufacturers' systems, and manufacturers could add products. — [Greater London Authority](https://www.london.gov.uk/what-we-do/housing-and-land/improving-quality/prism-20-housing-design-app-encourage-uptake-mmc) [V]; [ArchDaily](https://www.archdaily.com/920962/london-launches-open-source-app-for-homebuilding) [I]. **Nothing recent was found, so its current status is unknown.**
- **Hypar 1.0** aimed at an app-store model for design functions. In 2020 it reported cheaper rates for people who shared, and a fee of about $10 a month for five private functions. — [Architosh, 2020](https://architosh.com/2020/03/insider-hypar-looks-to-unlock-aec-industry-expertise-via-computational-design-ecosystem/) [I]; [Construction Management](https://constructionmanagement.co.uk/app-store-style-design-platform-aims-revolutionise/) [I]
- **Higharc** sells builders its own library of 74 configurable plans. — [Higharc](https://www.higharc.com/ready-to-build/home-plans-library) [V]
- **Configura CET** (furniture and kitchens): manufacturers publish rule-carrying extensions in a marketplace and control who gets them. — [I+S Design](https://www.iands.design/interior-design/technology/article/10172805/configura-opens-new-cet-designer-marketplace) [I, article about 12 years old]
- **WikiHouse**: files are share-alike. Improvements to the system must be published; individual project plans need not be. — [WikiHouse blocks](https://www.wikihouse.cc/blocks) [V]; [GitHub, Skylark](https://github.com/wikihouseproject/Skylark) [V]
- APIs exist but were not studied: Finch has a Grasshopper connection (links above), and TestFit announced a connector for AI assistants in July 2026. — [TestFit news](https://www.testfit.io/news/no-trust-falls-testfits-mcp-keeps-ai-contained-in-reality) [V]
- House-plan shops sell fixed drawings, not adapting plans; one returns 70% of revenue to the architect. — [Akashi](https://akashidesigns.com/architects) [V]

### Inferences
- Finch's public switch proves the mechanism, not the demand. It sits in an expert plug-in, not in the main plan editor pages read, and
  no evidence was found of who uses it or how good the public plans are.
- Cross-company sharing works where the publisher **gains when others use it**: a manufacturer sells more product. An architect who
  publishes a flat system has no such built-in reward, which matters for the open, paid or in-firm comparison.
- Informed Design's "obsolete" flag is the only version handling found. Finch uploads never update an earlier one. A rule pack needs better.

### Gaps
- No open interchange format for adapting room or flat layouts was found. No evidence was found of how many firms ever sold or shared Hypar functions. Finch's terms for public plans (ownership, credit, review) were not found in the pages read.

## Can any of them explain why an element is where it is, or name a rule's source?

### Takeaway
None was found that does either for a generated wall or room. Some come close: Finch shows **how far** a plan was bent, and
code-checking tools cite a clause for a **problem**. This is a search result, not proof that nobody does it.

### Cited Findings
- **How hard this was looked for:** four searches aimed directly at it (generated layouts that explain placement; rule traceability in Finch, qbiq, TestFit and Augmenta; source citation in space-planning tools; design-rationale tools in BIM), plus the product searches above.
- Finch shows a score for each space, and hovering a node lists every rule on it with the required value, passing or failing. — [Finch docs, score drawers](https://docs.finch3d.com/docs/schedules/schedules-elsewhere) [V, read]; [Finch docs, Graph rules](https://docs.finch3d.com/docs/compliance/graph-rules) [V, read]. This explains fit and minimums. It does not say who set a rule or why.
- Hypar's library items show who added them and when. — [Hypar docs, Furnish](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./furnish-and-equipment-including-using-your-own-standards) [V, read]. That names a person for a **layout**, inside one group, not for a rule.
- Code tools cite sections: UpCodes Copilot returns code sections as citations, and InspectMind cites sheet and code. — [Nomic comparison](https://www.nomic.ai/compare/best-ai-for-code-compliance) [W, written by a competitor; exact page to verify]
- Snaptrude says its programme generation draws on ADA, IBC, BOMA and Neufert. — [Snaptrude](https://www.snaptrude.com/blog/ai-floor-plan-generator) [V; exact page to verify]. No extract shows a source attached to an individual room.
- A research prototype, not a product: a 2022 Revit add-in recorded reasons on building elements with "Explanation Tags" and "Design Episodes". The designer typed them. — [CAADRIA 2022](https://papers.cumincad.org/data/works/att/caadria2022_76.pdf) [I]
- A trade article notes that a BIM model can keep every edit without explaining why the design changed. — [ENGtechnica, Oct 2026](https://engtechnica.com/bim-decision-logs-preserve-design-intent/) [I, about Snaptrude's approach]
- Keough of Hypar is betting on AI inference over fixed data structures; the article answers that structure is what makes tools predictable enough to sign off. — [AEC Magazine, Apr 2026](https://aecmag.com/bim/hypars-big-bet-against-schema/) [I]

### Inferences
- Stroom's "why is this wall here", with a named author and source for each rule, looks like open ground. It should be described as
  "we found no product showing this", not as "first".

### Gaps
- Features behind a login or shown only in demos could not be checked. Vendors were not asked.

## What do users complain about, and who closed, was bought or changed direction?

### Takeaway
The recurring complaints are too little manual control, odd-shaped sites, a steep start, and layouts that break when copied. Two
events matter most for Stroom: Finch was bought this month, and Hypar gave up its open function model.

### Cited Findings

**Complaints**
- TestFit: limited freedom to place units by hand, manual mode is hard to use, trouble on small irregular city sites, some crashes. — [Capterra](https://www.capterra.com/p/232707/TestFit/) [U]; [Software Advice](https://www.softwareadvice.com/construction/testfit-profile/) [U; exact page to verify]. Mixed dates; some may be fixed.
- Finch: a steep start for advanced features, and price for a solo architect. — [illustrarch](https://illustrarch.com/articles/75056-finch3d-review.html) [W]; [Futurepedia](https://www.futurepedia.io/tool/finch-3d) [W; exact page to verify]. **No first-hand architect forum threads on Finch's stretching quality were found.**
- Skema: AEC Magazine found it suited to rectilinear, repetitive building types. — [AEC Magazine](https://aecmag.com/bim/bim-workflow-compression-with-skema/) [I]
- Higharc: hard to extend, a learning curve, and builders must leave their Revit libraries behind. — [G2](https://www.g2.com/products/higharc/reviews?qs=pros-and-cons) [U]; [Teardown](https://www.teardown.ai/companies/higharc) [W]
- Snaptrude lists its own limits: a bed and bedside table move separately unless grouped; editing a master layout does not update copies; nothing stops furniture wider than its wall. — [Release 3.52.1](https://www.snaptrude.com/product-releases/3-52-1) [V]
- Hypar 2.0 at launch put the same amount of furniture in rooms of different size. — [BIM Pure, 2024](https://www.bimpure.com/blog/inside-hypar-2-the-future-of-space-planning) [I]. Later docs say suggestions now change with size.
- Plain Revit, the common alternative: mirrored unit groups can misbehave, and small variations need workarounds. — [Autodesk forum](https://forums.autodesk.com/t5/revit-architecture-forum/issues-with-the-groups-mirroring-families/td-p/7050340) [U]; [Revit Forum](https://www.revitforum.org/forum/revit-architecture-forum-rac/architecture-and-general-revit-questions/25661-highrise-apartmnt-workflow/page2) [U]. Old threads.
- Demand signal: Autodesk users asked for reusable floor plans and saved unit types in Forma. — [Reusable floor plans](https://forums.autodesk.com/t5/forma-for-design-forum/idea-reusable-floor-plans/td-p/11956836) [U]; [Apartment types](https://forums.autodesk.com/t5/forma-forum/visualising-and-scheduling-apartment-types-unit-mix/td-p/12476384) [U]

**Closed, bought or changed**
- **Finch → Chaos**, reported 9 December 2026, price undisclosed. Integration with Enscape is targeted for Q2 2027, and a combined product is planned for later in 2027. No immediate change to licensing, pricing or support; the Rhino, Grasshopper, Revit, Archicad and Forma links stay. — [AEC Magazine, 9 Dec 2026](https://aecmag.com/cad/chaos-acquires-finch-to-expand-into-ai-driven-architectural-design/) [I, read]. Extracts add that the founders are staying ([Chaos](https://www.chaos.com/finch) [V; exact page to verify]) and that the future of standalone Finch after 2027 is not stated ([Construction Industry AI](https://www.constructionindustry.ai/ma/chaos-acquires-finch-generative-building-design-enscape/) [I]).
- **Spacemaker → Autodesk**, 2020, $240M. — [TechCrunch](https://techcrunch.com/2020/11/17/spacemaker-ai-software-for-urban-development-is-acquired-by-autodesk-for-240m/amp/) [I]. It later became Forma [R].
- **Hypar 1.0 → 2.0**, September 2024: from a platform for people who write functions to a space-planning tool. A Hypar developer said version 1 served too many kinds of user, which hurt usability. — [BIM Pure](https://www.bimpure.com/blog/inside-hypar-2-the-future-of-space-planning) [I]; [Hypar on X](https://x.com/HyparAEC/status/1830963792186064953?lang=en) [V]
- **Modulous** (UK modular housing kit plus its TESSA design software) went into liquidation in January 2024 after a sale of the software fell through. A later report put its debts at £6.2M. — [Building Design](https://www.bdonline.co.uk/news/modular-housing-firm-modulous-enters-liquidation-after-buyer-deal-fails-to-materialise/5127538.article) [I]; [Development Finance Today](https://developmentfinancetoday.co.uk/article-desc-10168_Modulous%20went%20into%20liquidation%20owing%20%C2%A36.2m%20to%20creditors) [I]
- **Swapp** moved to documentation (see above). **Skema** closed a seed round in March 2026, amount undisclosed. — [EIN Presswire](https://www.einpresswire.com/article/896126880/skema-ai-closes-strategic-funding-round-backed-by-aec-industry-leaders-venture-investors-and-family-offices) [V]
- **Digital Blue Foam**: listed as active in Singapore, last annual return filed September 2026. — [Companies.sg](https://www.companies.sg/business/201918486K/DIGITAL-BLUE-FOAM-PTE-LTD) [I]

### Inferences
- Hypar is the best warning for a rule marketplace: rules written as code by a few experts did not become its lasting product. The
  stated reason was usability, so it does not prove that sharing itself has no demand.
- Modulous shows the risk of tying a planning system to one builder's business. When that business failed, the software went too.

### Gaps
- Reddit and G2 threads could not be opened. Complaint evidence is thin and undated.

## Pricing and target user

### Takeaway
Finch and TestFit prices are now confirmed; the rest are scarce or conflict, so none of those should be quoted without checking. Firm-wide

### Cited Findings

| Product | Target user | Price signal |
|---|---|---|
| Finch | Architects; housing, and offices since 2026 | Free edition; Basic €79 a month; Enterprise from €14,500 a year for three users. — [AEC Magazine, 9 Dec 2026](https://aecmag.com/cad/chaos-acquires-finch-to-expand-into-ai-driven-architectural-design/) [I, read]. The free plan includes your own plan library. — [Finch docs, Plans and billing](https://docs.finch3d.com/account-and-organization/plans-and-billing) [V, read] |
| TestFit | Developers, architects | Site Solver, the plan with your own unit types, starts at $15,000 a year per organisation. Smaller plans are $75 and $195 a month per user. No free trial. — [TestFit pricing](https://www.testfit.io/pricing) [V, read] |
| Snaptrude | Architects | **Sources conflict**: Organisation tier $100 a month or $1,199. — [itechguides](https://www.itechguides.com/best/architectural-design-software/snaptrude/) [W]; [Snaptrude](https://www.snaptrude.com/blog/bim-software-pricing-compared-2026-per-seat-floating-per-project-and-no-contract-plans) [V] |
| Laiout, qbiq | Office landlords and brokers | No public prices. — [MeltFlex](https://www.meltflexai.com/blog/best-ai-space-planning-tools-architects) [W] |
| Swapp | Architecture firms | Not published. — [Construction Industry AI](https://www.constructionindustry.ai/tools/design/swapp/) [W] |
| Designbotic / Kolega | Housing developers | €220 a month. — [DataDrivenAEC](https://datadrivenaec.com/tools/designbotic) [W] |

### Gaps
- No public price found for Skema, Hypar (current), Higharc, KOPE, ARCHITEChTURES or Informed Design.

## Gaps and lessons for Stroom

### Takeaway
Do not rebuild a flat generator: that is crowded and well funded. The open space is **a small, readable, versioned rule set with an
author and a source on every rule, that one architect hands to another**. Finch's docs show a plan can already be published to other firms, so the
plan alone is not new; the reasons travelling with it would be. Borrow the interaction from Finch and TestFit.

### Cited Findings
**Already solved elsewhere** (evidence above)
- Stretching a saved flat with some walls held still: [Finch docs, Manage the plan library](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library) [V, read], [Skema](https://www.skema.ai/knowledge-center/v/supercharging-hospitality-design-discovering-why-skema-is-called-a-fast-forward-button-for-design).
- Publishing an adapting plan for anyone to use: [Finch docs, Upload plans from Grasshopper](https://docs.finch3d.com/docs/first-steps/grasshopper/upload-objects-and-plans-from-grasshopper) [V, read].
- Choosing a different variant at corners and ends: [TestFit](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals).
- Pulling units out of old Revit projects: [Skema](https://www.skema.ai/blog/supercharging-hospitality-design-rapid-prototyping-with-skemas-design-catalogs).
- One company publishing limits that another works within: [Informed Design](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html), for products only.

**Three patterns worth copying**
1. **Three wall states plus a stretch preview** ([Finch docs, Manage the plan library](https://docs.finch3d.com/docs/plan-library/manage-the-plan-library)). Click a wall: may change, fixed length, or may grow but not shrink. Then drag the edge and watch. The author tests the layout while making it, with no form to fill in.
2. **A fit result that opens up** ([Finch docs, Assign a plan](https://docs.finch3d.com/docs/units/assign-a-plan-to-a-unit); [Finch docs, score drawers](https://docs.finch3d.com/docs/schedules/schedules-elsewhere)). Say plainly whether a saved layout fits, fits if stretched, or does not fit, and offer a different action for each. Let the **worst** rooms drive the score, and show which they are.
3. **Variants by position, with a swap that sticks** ([TestFit](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals)). Name the positions (middle, inside corner, outside corner, end), draw one side, mirror the other. A person's swap is never undone by a later re-solve.

A smaller fourth: a **release marked obsolete** flags every place it was used ([Informed Design](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html)).

### Inferences
- **What nobody was found doing:** sharing planning **rules** between architects in different firms; an author and a source on each rule;
  saying which rule put an element there; showing what happens when two authors' rules disagree; an open format for adapting layouts.
- **How the patterns meet Stroom's principles.** All three can be shown as ghosts that need a tap. TestFit places variants
  automatically, so copy its choices, not its automatic placing.
- **Three warnings.** (1) Furniture must be related to other furniture as well as to walls; Snaptrude's bed and bedside table is the
  example. (2) Decide early whether editing the original updates the copies. (3) Do not ask authors to write code; that was Hypar 1.0.
- **A cheap first trial.** One bathroom, drawn once, with wall states, a stretch preview and a source on each number, applied to
  three rooms of different size. Finch and Snaptrude show the interaction is workable; adding the author and source to each rule is the new part.
- **Timing.** Autodesk has announced a saved apartment library, and Chaos now owns Finch, which already has a public plan library. Expect
  shared **layouts** to become ordinary. Shared **rules with sources** are less exposed to that.

### Gaps
- TestFit's help centre needs a login, so how its unit libraries are stored and shared rests on an extract. Ask TestFit, or someone with an account.
- No independent test of how well Finch's stretched plans hold up was found. A trial looks possible at no cost: the free plan includes your own plan library, and the page describing **Adapt to unit** carries no paid-plan notice, unlike the page for generating plans. — [Finch docs, Plans and billing](https://docs.finch3d.com/account-and-organization/plans-and-billing) [V, read]; [Finch docs, Assign a plan](https://docs.finch3d.com/docs/units/assign-a-plan-to-a-unit) [V, read]. Finch's pages disagree on which paid plan includes generation (Pro on one, Enterprise on another).
- Before relying on Finch's public library as a rival, look inside it: how many plans, from whom, and under what terms.
