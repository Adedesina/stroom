# Existing products: does something already do this?

Research date: 2026-12-23.

**Read this first: how strong the evidence is.** This session's network settings block every vendor and press site that was
tried (docs.finch3d.com, support.testfit.io, docs.hypar.io, intercom.help, aecmag.com). **No product page was opened or read in
full.** About 70 web searches were run, many limited to the vendor's own help site. Everything below therefore comes from
**search extracts** (quotes and summaries the search tool returned from the linked page). Check the exact wording on the linked
page before quoting it. Where one search returned several pages and it was not clear which one held a line, the finding says
"exact page to verify". No product was used or tested.

Labels on each finding:
- **[V]** search extract from the vendor's own page. A vendor claim, even when it is a help article.
- **[I]** search extract from an independent source: trade press, news, or a public register.
- **[U]** search extract of user reviews or forum posts.
- **[W]** weak: a directory, AI-tool list or affiliate-style review. Treat as a hint only.
- **[R]** recalled, not checked in this session.

## Summary: does something already do this?

### Takeaway
Partly. **Finch** is the closest match: an architect draws a flat, marks which walls may stretch, saves it to a library, and
the software fits it to a new outline. **TestFit**, **Skema** and **Snaptrude** each solve one more piece. No product was found that
lets one architect publish a set of planning rules that an architect in **another firm** can apply, with the source of each rule
attached. The nearest cross-company sharing is for **manufactured products** (Autodesk Informed Design, KOPE, PRiSM), not for
planning know-how.

### Cited Findings

| Product | How knowledge gets in | Form it is stored in | How it meets a new outline | Shared beyond one firm? | Status, Dec 2026 |
|---|---|---|---|---|---|
| **Finch** | Draw a flat, mark walls, save. Enterprise: Finch loads your old plans for you | Plan template with wall constraints, tags, region | Scores each library plan against the unit, then stretches it | Finch's own public library, plus personal and organisation libraries. No route found for an outsider to publish | Bought by Chaos, Dec 2026 |
| **TestFit** | Unit editor; convert a solved building's units to a "kit of parts" | Named unit library, saved to cloud or locally | Dynamic units stretch; kit units keep their size; corner variants swap | Not found | Active (release 5.26) |
| **Skema** | Extract modules from past Revit projects | Design Catalog of units with BIM data and dimension limits | "Morphs" units: stretch, squeeze, angle | Not found; described as the firm's own IP | Active, seed round Mar 2026 |
| **Snaptrude** | Select any set of elements as a source layout | An instance copy, no layout library | Maps source walls to target walls, re-anchors contents | Team libraries inside a firm | Active |
| **Hypar** | Send rooms from Revit; name spaces | Space types and room layouts | Suggests layouts by name and size; "Fit to space" | 1.0 had an open function-sharing model; 2.0 is team or organisation | Active, about 18 staff (estimate) |
| **Autodesk Forma** | Save a housing type as a template | Template in a Hub library | Dragged on to a site; filling a building from a library is announced, not shipped | Within a Hub | Active |
| **Informed Design** | Manufacturer sets parameters and block-built rules in Inventor | Versioned product with exposed parameters | Designer changes only what the rules allow | **Yes**, publicly or by shared folder | Active |
| **KOPE** | Manufacturer's rules encoded as a "rule book" | Rule-based configurator | Places products in the model automatically | **Yes**, KOPE Market | Active |
| **Higharc** | Builder's plans rebuilt as rooms, options and rules | Structured home model | Configured by lot, community, option | Sells its own 74 plans to builders | Active |
| **ARCHITEChTURES** | Numbers typed as design criteria; saved presets | Preset of areas and dimensions | Generates the building from the criteria | Not found | Active |

(Sources for each row are in the sections below.)

### Inferences
- The owner's idea splits into parts that exist separately. Stretching saved flats is solved. Sharing **between architects**, with
  sources, is the part nobody was found doing.
- Every shipping residential tool found stores **example layouts plus a few limits**, not a written rule language. Written rules
  appear mainly where a manufacturer controls a product.

### Gaps
- Closed help pages, in-app features and sales demos were not visible. "Not found" means not found in search extracts.

## What exactly is captured and reused?

### Takeaway
Four different things get captured: a **drawn plan with marks on its walls** (Finch), a **unit from past BIM work with dimension
limits** (Skema), **numbers only** (ARCHITEChTURES, qbiq), and **code or blocks written by an expert** (Hypar 1.0, Informed Design).

### Cited Findings

**Finch**
- A drawn plan is saved with "Save to Library"; tags make it easier to find later. — [Finch docs, Adaptive Plan Library](https://docs.finch3d.com/unit-plan-studio/adaptive-plan-library) [V]
- Finch says one library plan can be used "in 1000 new shapes" while keeping your regulations. — [Finch docs](https://docs.finch3d.com/unit-plan-studio/adaptive-plan-library) [V, marketing claim]
- Enterprise: Finch takes plans "in any format (.dwg, .pdf, .jpg, etc)" and builds a library private to the firm. — [Finch docs, Enterprise](https://docs.finch3d.com/unit-plan-studio/enterprise-generate-unit-plan) [V]
- **Graph Rules** are separate from plans: baseline rules such as minimum bedroom size, bathroom size and overall unit limits. The docs recommend setting them before assigning plans. — [Finch 101](https://docs.finch3d.com/courses/finch-101/finch-101-generating-unit-plans) [V]
- Enterprise customers can have shared plan libraries, furniture libraries, graph rules and compliance checks. — [Finch pricing page](https://hubspot.finch3d.com/pricing-4) [V]

**TestFit**
- Default units are "dynamic": they stretch to fill the building. "Convert to a kit of parts" turns the units of the current result into an editable library, and a converted unit no longer stretches. — [TestFit help, Units Layer](https://support.testfit.io/knowledge/unit-editor) [V]
- The library can be named and saved to the cloud, then applied to later projects. — [TestFit help](https://support.testfit.io/knowledge/unit-editor) [V]; a storage tutorial also shows "save locally" — [TestFit help](https://support.testfit.io/knowledge/can-testfit-accomplish-storage-units) [V]

**Skema**
- Modules are isolated in the BIM software and extracted as "unitized design elements". — [Skema blog](https://www.skema.ai/blog/supercharging-hospitality-design-rapid-prototyping-with-skemas-design-catalogs) [V]
- AEC Magazine calls it a "knowledge reuse engine". — [AEC Magazine](https://aecmag.com/concept-design/skema-beta-design-automation/) [I]
- Catalogue items keep the source model's BIM standards. — [Skema blog](https://www.skema.ai/blog/ai-pickleball-and-design-catalogs-your-burning-questions-about-skema) [V]

**Hypar**
- Version 1 stored knowledge as **functions**. The public HyparSpace repository splits them into zone-planning functions (building shape in, spaces out) and layout functions (spaces in, furniture out). — [GitHub, HyparSpace](https://github.com/hypar-io/HyparSpace) [V]
- Version 2: room standards are sent from Revit and saved to a library. — [Hypar Quick Start](https://docs.hypar.io/getting-started/quick-start-guide) [V]
- Revit rooms become "flexible blocks whose contents adapt when you reshape them". — [Hypar, Work with Revit](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./work-with-revit) [V]

**Snaptrude**
- "Smart Layouts" adapt one furnished room to other spaces. Since release 3.52.1 any selected elements can be the source. — [Release 3.52.1](https://www.snaptrude.com/product-releases/3-52-1) [V]
- Firms can upload their own room-size standards; without them the AI falls back on published benchmarks. — [Snaptrude for firms](https://www.snaptrude.com/for-firms) [V; exact page to verify]

**Autodesk**
- Forma: a housing type can be saved as a template to your library and Hub, then added in bulk. — [Autodesk tutorial](https://www.autodesk.com/learn/ondemand/tutorial/creating-housing-units) [V]
- Announced at AU 2026 (October): a saved library of preferred apartment types **will** populate a building directly in Forma Building Design. Future tense, no date found. — [Autodesk Forma blog](https://blogs.autodesk.com/forma/2026/10/14/what-autodesk-forma-announced-au-2026/) [V]; [PLM Advisors](https://plmadvisors.com/tools/plm-news/what-was-announced-for-autodesk-forma-s-design-solutions-at-au-2026-zj944) [I]
- Its separate Building Layout Explorer is described by Autodesk as early research, not something to rely on. — [Autodesk Forma blog](https://blogs.autodesk.com/forma/2026/10/14/what-autodesk-forma-announced-au-2026/) [V]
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
- For firm-wide libraries, Finch, qbiq and ARCHITEChTURES all offer to load the knowledge **for** the customer. This suggests that
  authoring is slow or hard, though no vendor says so.

### Gaps
- No public file format was seen for Finch, TestFit or Skema libraries.
- Hypar's public code may show how it stores a room layout. Permission to attach that repository was refused in this session, so it was not read.
- **Dropped:** Maket (one comparison lists its rule awareness as "None stated", [Arch2O](https://www.arch2o.com/ai-floor-plan-generators-compared-maket-vs-architechtures-vs-hypar/) [W]); Arcol (no unit-library feature found, [Architosh](https://architosh.com/2026/01/a-new-center-of-gravity-arcol-is-rebuilding-architectural-authoring/) [I]); Digital Blue Foam (vendor-supplied typologies, [DBF](https://digitalbluefoam.com/feature-main-cat/ai-generative-design) [V]).
- One search for Giraffe, Parafin, Kreo and Blocktype found nothing usable, so they were **not assessed**.

## Which fit saved plans to a new perimeter, and how is "stretch, fixed, swap" marked?

### Takeaway
Finch marks **walls**, Skema marks **dimensions**, TestFit marks **whole units** and offers **variants by position**, and Snaptrude asks
for no marks and infers them from which wall things touch. No product was found that combines all three ideas.

### Cited Findings
- **Finch: three states per wall.** Free by default; one click locks it (red); a second click makes it "extendable": it may grow but not shrink, suggested for doorways and rooms with a minimum width. — [Finch docs, constraints](https://docs.finch3d.com/courses/drawing-and-generating-floor-plans-in-finch/adding-furniture-and-constraints) [V]
- **Finch: stretch preview.** The author drags the plan's edges to see how it will behave before saving. — [Finch docs](https://docs.finch3d.com/unit-plan-studio/adaptive-plan-library) [V]
- **Finch: fit score.** Each library plan gets an Adaptivity Score for how much it must be changed. Results under 75% are hidden by default. A drawer shows how much each room stretched and flags daylight. — [Finch docs, Assign Adaptive Plans](https://docs.finch3d.com/unit-plan-studio/assign-adaptive-plans) [V]
- **Finch: two ways to place.** "Assign" pastes the plan unchanged; "Adapt" rotates and stretches it. — [Finch docs](https://docs.finch3d.com/unit-plan-studio/assign-adaptive-plans) [V]
- **Skema: limits per dimension.** A demo sets a bathroom pod to a fixed size and gives other dimensions a minimum and maximum. — [Skema demo transcript](https://www.skema.ai/knowledge-center/v/supercharging-hospitality-design-discovering-why-skema-is-called-a-fast-forward-button-for-design) [V]
- **TestFit: variants by position.** In release 5.26, inside corners, outside corners and dead ends can each hold up to three variants. You draw one side and the solver mirrors it. The solver picks the best fit for the unit mix; a right-click swaps it, and the swap survives later re-solves. — [TestFit 5.26](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals) [V]
- **Snaptrude: anchors are inferred.** Each interior wall ties to its nearest exterior wall and re-attaches to the matching wall. Doors and windows keep their distance from the nearest wall end. The door wall turns to face the corridor. — [Release 3.52.1](https://www.snaptrude.com/product-releases/3-52-1) [V]; [Smart Layouts help](https://help.snaptrude.com/en/articles/14058716-smart-layouts) [V, describes the older version in part]
- **Hypar:** a resized room gets new suggestions, and "Fit to space" adjusts a layout. — [Hypar docs, AI features](https://docs.hypar.io/guides-task-based-how-tos-for-everything-you-do-in-hypar./use-ai-features) [V; exact page to verify]

### Inferences
- TestFit's choice is all-or-nothing per unit: it stretches or it is fixed. Finch and Skema are finer, and closer to how an
  architect thinks ("the bathroom stays, the living room gives").
- Finch's "may grow, not shrink" is one click and covers most minimum-size cases without typing a number.

### Gaps
- Not found: how Finch behaves on angled or curved outlines, or whether a plan can swap to another variant part-way through a stretch.

## Can plans or rules be shared between firms? Any open format, API or marketplace?

### Takeaway
As far as the extracts show, architects' plans and rules stay inside one account or organisation in every current design tool
checked. Cross-company sharing exists for
**manufacturers' products**. Hypar tried an open marketplace of design knowledge and later moved away from it.

### Cited Findings
- Finch searches three libraries together: its public one, yours, and your organisation's. Each plan is labelled with the library it came from. — [Finch Grasshopper reference](https://docs.finch3d.com/docs/first-steps/grasshopper/grasshopper-component-reference) [V]
- Uploading to an organisation library needs permission. — [Finch Archicad reference](https://docs.finch3d.com/docs/first-steps/archicad/archicad-plug-in-reference) [V]
- **Informed Design** products can be shared publicly and used by people outside the publisher's cloud account. Marking a version obsolete flags existing copies in projects and stops new ones. — [Autodesk help FAQ](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html) [V]
- **KOPE Market** is a supplier catalogue linking manufacturers with designers. — [KOPE](https://www.kope.ai/resources/blog/kope-market-the-indispensable-resource-for-off-site-supply-chains) [V]. No independent adoption figures were found.
- **PRiSM** (London, 2019, revised 2020) was free, open source and combined London's spatial rules with manufacturers' systems, and manufacturers could add products. — [Greater London Authority](https://www.london.gov.uk/what-we-do/housing-and-land/improving-quality/prism-20-housing-design-app-encourage-uptake-mmc) [V]; [ArchDaily](https://www.archdaily.com/920962/london-launches-open-source-app-for-homebuilding) [I]. **Nothing recent was found, so its current status is unknown.**
- **Hypar 1.0** aimed at an app-store model for design functions. In 2020 it reported cheaper rates for people who shared, and a fee of about $10 a month for five private functions. — [Architosh, 2020](https://architosh.com/2020/03/insider-hypar-looks-to-unlock-aec-industry-expertise-via-computational-design-ecosystem/) [I]; [Construction Management](https://constructionmanagement.co.uk/app-store-style-design-platform-aims-revolutionise/) [I]
- **Higharc** sells builders its own library of 74 configurable plans. — [Higharc](https://www.higharc.com/ready-to-build/home-plans-library) [V]
- **Configura CET** (furniture and kitchens): manufacturers publish rule-carrying extensions in a marketplace and control who gets them. — [I+S Design](https://www.iands.design/interior-design/technology/article/10172805/configura-opens-new-cet-designer-marketplace) [I, article about 12 years old]
- **WikiHouse**: files are share-alike. Improvements to the system must be published; individual project plans need not be. — [WikiHouse blocks](https://www.wikihouse.cc/blocks) [V]; [GitHub, Skylark](https://github.com/wikihouseproject/Skylark) [V]
- APIs exist but were not studied: Finch has a Grasshopper connection (link above), and TestFit announced a connector for AI assistants in July 2026. — [TestFit news](https://www.testfit.io/news/no-trust-falls-testfits-mcp-keeps-ai-contained-in-reality) [V]
- House-plan shops sell fixed drawings, not adapting plans; one returns 70% of revenue to the architect. — [Akashi](https://akashidesigns.com/architects) [V]

### Inferences
- Cross-company sharing works where the publisher **gains when others use it**: a manufacturer sells more product. An architect who
  publishes a flat system has no such built-in reward, which matters for the open, paid or in-firm comparison.
- "Obsolete" flags are the only version handling found in any product. A rule pack needs the same.

### Gaps
- No open interchange format for adapting room or flat layouts was found. No evidence was found of how many firms ever sold or shared Hypar functions.

## Can any of them explain why an element is where it is, or name a rule's source?

### Takeaway
None was found that does either for a generated wall or room. Some come close: Finch shows **how far** a plan was bent, and
code-checking tools cite a clause for a **problem**. This is a search result, not proof that nobody does it.

### Cited Findings
- **How hard this was looked for:** four searches aimed directly at it (generated layouts that explain placement; rule traceability in Finch, qbiq, TestFit and Augmenta; source citation in space-planning tools; design-rationale tools in BIM), plus the product searches above.
- Finch's drawer breaks a score down by room and daylight. — [Finch docs](https://docs.finch3d.com/unit-plan-studio/assign-adaptive-plans) [V]. This explains fit, not reasons.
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
- **Finch → Chaos**, announced about 9 December 2026, price undisclosed, founders staying. Integration with Enscape is aimed at Q2 2027. Existing plans and logins are unchanged for now. — [AEC Magazine](https://aecmag.com/cad/chaos-acquires-finch-to-expand-into-ai-driven-architectural-design/) [I]; [Architosh](https://architosh.com/2026/12/chaos-buys-finch-enters-aec-agentic-ai-design-tool-market/) [I]; [Chaos](https://www.chaos.com/finch) [V]. Whether standalone Finch lasts after 2027 is not stated. — [Construction Industry AI](https://www.constructionindustry.ai/ma/chaos-acquires-finch-generative-building-design-enscape/) [I]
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
Public prices are scarce, and third-party figures conflict, so none should be quoted without checking. Firm-wide shared libraries are sold as an enterprise feature.

### Cited Findings

| Product | Target user | Price signal |
|---|---|---|
| Finch | Architects, housing | Free tier; Basic about €79 a month; Enterprise from €14,500 a year for three seats. — [Finch pricing](https://hubspot.finch3d.com/pricing-4) [V]; figures as reported by review sites such as [tooliverse](https://tooliverse.ai/tools/finch3d) [W; exact page to verify]. Other sites give older figures (€49 a month, €12,000 a year) |
| TestFit | Developers, architects | Site Solver from near $8,000 a year. — [Visiomake](https://visiomake.com/en/blog/ki-software-fuer-architekten-2026-vergleich) [W, single source] |
| Snaptrude | Architects | **Sources conflict**: Organisation tier $100 a month or $1,199. — [itechguides](https://www.itechguides.com/best/architectural-design-software/snaptrude/) [W]; [Snaptrude](https://www.snaptrude.com/blog/bim-software-pricing-compared-2026-per-seat-floating-per-project-and-no-contract-plans) [V] |
| Laiout, qbiq | Office landlords and brokers | No public prices. — [MeltFlex](https://www.meltflexai.com/blog/best-ai-space-planning-tools-architects) [W] |
| Swapp | Architecture firms | Not published. — [Construction Industry AI](https://www.constructionindustry.ai/tools/design/swapp/) [W] |
| Designbotic / Kolega | Housing developers | €220 a month. — [DataDrivenAEC](https://datadrivenaec.com/tools/designbotic) [W] |

### Gaps
- No public price found for Skema, Hypar (current), Higharc, KOPE, ARCHITEChTURES or Informed Design.

## Gaps and lessons for Stroom

### Takeaway
Do not rebuild a flat generator: that is crowded and well funded. The open space is **a small, readable, versioned rule set with an
author and a source on every rule, that one architect hands to another**. Borrow the interaction from Finch and TestFit.

### Cited Findings
**Already solved elsewhere** (evidence above)
- Stretching a saved flat with some walls held still: [Finch](https://docs.finch3d.com/courses/drawing-and-generating-floor-plans-in-finch/adding-furniture-and-constraints), [Skema](https://www.skema.ai/knowledge-center/v/supercharging-hospitality-design-discovering-why-skema-is-called-a-fast-forward-button-for-design).
- Choosing a different variant at corners and ends: [TestFit](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals).
- Pulling units out of old Revit projects: [Skema](https://www.skema.ai/blog/supercharging-hospitality-design-rapid-prototyping-with-skemas-design-catalogs).
- One company publishing limits that another works within: [Informed Design](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html), for products only.

**Three patterns worth copying**
1. **Three wall states plus a stretch preview** ([Finch](https://docs.finch3d.com/courses/drawing-and-generating-floor-plans-in-finch/adding-furniture-and-constraints)). Click a wall: free, held, or may grow but not shrink. Then drag the edge and watch. The author tests the rule while making it, with no form to fill in.
2. **A fit score that opens up** ([Finch](https://docs.finch3d.com/unit-plan-studio/assign-adaptive-plans)). Rank the saved layouts by how much each must bend, and show which rooms bent. Offer "place as drawn" and "adapt" as separate choices.
3. **Variants by position, with a swap that sticks** ([TestFit](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals)). Name the positions (middle, inside corner, outside corner, end), draw one side, mirror the other. A person's swap is never undone by a later re-solve.

A smaller fourth: a **release marked obsolete** flags every place it was used ([Informed Design](https://help.autodesk.com/view/AVRF/ENU/?guid=AVRF_About_faq_html)).

### Inferences
- **What nobody was found doing:** architect-to-architect sharing across firms; a source on each rule; saying which rule put an element
  there; showing what happens when two authors' rules disagree; an open format for adapting layouts.
- **How the patterns meet Stroom's principles.** All three can be shown as ghosts that need a tap. TestFit places variants
  automatically, so copy its choices, not its automatic placing.
- **Three warnings.** (1) Furniture must be related to other furniture as well as to walls; Snaptrude's bed and bedside table is the
  example. (2) Decide early whether editing the original updates the copies. (3) Do not ask authors to write code; that was Hypar 1.0.
- **A cheap first trial.** One bathroom, drawn once, with wall states, a stretch preview and a source on each number, applied to
  three rooms of different size. Finch and Snaptrude show the interaction is workable; adding the author and source to each rule is the new part.
- **Timing.** Autodesk has announced a saved apartment library and Chaos now owns Finch. In-firm libraries will probably become a
  standard feature of large tools. Cross-firm sharing with sources is less exposed to that.

### Gaps
- Before the final report leans on Finch, someone should open these three pages, which carry most of the weight here:
  [constraints](https://docs.finch3d.com/courses/drawing-and-generating-floor-plans-in-finch/adding-furniture-and-constraints),
  [assigning plans](https://docs.finch3d.com/unit-plan-studio/assign-adaptive-plans) and
  [TestFit 5.26](https://www.testfit.io/blog/testfit-5-26-buildable-plans-defensible-deals).
- A hands-on trial of Finch would settle how well stretched plans hold up; no independent test was found. Reviews say the free tier excludes generation, and disagree on what Basic includes ([tooliverse](https://tooliverse.ai/tools/finch3d) [W; exact page to verify]), so a paid month may be needed.
